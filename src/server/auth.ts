import "server-only";

import type { NextResponse } from "next/server";
import { z } from "zod";

import type {
  AuthResultDto,
  AuthSessionDto,
  ChangePasswordResultDto,
  RegistrationResultDto,
  TokenPairDto,
  UserProfileDto,
} from "@/contracts";
import {
  AccountStatus as DatabaseAccountStatus,
  BanScope,
  RefreshTokenStatus,
  SessionClientType,
  Simulator as DatabaseSimulator,
  type Prisma,
  UserRole,
} from "@/generated/prisma/client";
import { hasAdminPermission, type AdminPermission } from "./admin-permissions";
import { authCookieNames } from "@/lib/auth-cookies";
import { isCountryCode } from "@/domain/catalogs";

import { writeAudit } from "./audit";
import { recordAuthenticatedUserRiskSignals } from "./account-risk";
import {
  createRegistrationApplication,
  resendRegistrationVerification,
  verifyRegistrationEmail,
} from "./account-registration";
import { getDatabase } from "./db";
import { acquireAvlpilotSessionLock } from "./avlpilot-session-lock";
import { dpopPublicJwkSchema, verifyDpopProof } from "./dpop";
import { registrationDeviceProofSchema } from "./registration-device";
import { getServerEnvironment } from "./env";
import { HttpProblem } from "./http";
import { getMailService, isEmailDeliveryEnabled } from "./mail";
import { enforceRateLimit } from "./rate-limit";
import {
  activeSessionForUser,
  endNetworkSession,
  getLiveSession,
} from "@/realtime/network-state";
import {
  accessTokenLifetimeSeconds,
  createAccessToken,
  createOpaqueToken,
  formatPilotId,
  hashPassword,
  hashSecret,
  normalizeEmail,
  passwordMatches,
  verifyAccessToken,
} from "./security";

const HOUR = 60 * 60 * 1000;
const FIFTEEN_MINUTES = 15 * 60 * 1000;
const SECOND = 1000;
const ACCESS_COOKIE = authCookieNames.access;
const REFRESH_COOKIE = authCookieNames.refresh;

function requireEmailDelivery(): void {
  if (isEmailDeliveryEnabled()) return;
  throw new HttpProblem(
    503,
    "Email delivery unavailable",
    "Transactional account email is temporarily unavailable.",
    undefined,
    { "Retry-After": "86400" },
    { code: "email_delivery_unavailable" },
  );
}

async function deliverTransactionalEmail(
  kind: "verification" | "password-reset" | "pilot-id-reminder",
  userId: string,
  ip: string,
  delivery: () => Promise<void>,
): Promise<boolean> {
  try {
    await enforceRateLimit("mail-provider:global", "resend-team", 4, SECOND, {
      event: "EMAIL_PROVIDER_RATE_LIMITED",
      title: "Email delivery busy",
      detail: "Wait before requesting another transactional email.",
    });
    await delivery();
    return true;
  } catch {
    try {
      await writeAudit({
        event: "EMAIL_DELIVERY_FAILED",
        outcome: "FAILURE",
        userId,
        ip,
        metadata: { kind },
      });
    } catch {
      console.error("Email delivery failure audit could not be written", {
        kind,
      });
    }
    return false;
  }
}

const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(128, "Use no more than 128 characters.")
  .regex(/[a-z]/, "Add a lowercase letter.")
  .regex(/[A-Z]/, "Add an uppercase letter.")
  .regex(/[0-9]/, "Add a number.")
  .regex(/[^A-Za-z0-9]/, "Add a symbol.");

export const registerRequestSchema = z.object({
  realName: z.string().trim().min(3).max(80),
  displayName: z.string().trim().min(2).max(40),
  email: z.email(),
  password: passwordSchema,
  countryCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/)
    .refine(isCountryCode, "Select a valid country."),
  preferredSimulator: z.enum(["msfs2024", "msfs2020", "xPlane11", "xPlane12"]),
  acceptRules: z.literal(true, { error: "You must accept the network rules." }),
  deviceProof: registrationDeviceProofSchema.optional(),
});

export const loginRequestSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().default(false),
});

export const pilotIdReminderRequestSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(128),
});

export const emailRequestSchema = z.object({ email: z.email() });
export const tokenRequestSchema = z.object({
  token: z.string().min(32).max(256),
});
export const resetConfirmSchema = tokenRequestSchema.extend({
  password: passwordSchema,
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});
export const desktopRefreshSchema = z
  .object({
    refreshToken: z.string().min(32).max(256),
    clientVersion: z.string().trim().min(1).max(32).optional(),
    instanceId: z.string().uuid().optional(),
    clientProduct: z.enum(["AVLPILOT", "AVLXPILOT"]).default("AVLPILOT"),
  })
  .superRefine((value, context) => {
    if (Boolean(value.clientVersion) === Boolean(value.instanceId)) return;
    context.addIssue({
      code: "custom",
      path: [value.clientVersion ? "instanceId" : "clientVersion"],
      message: "Client version and instance ID must be sent together.",
    });
  });
export const desktopLoginRequestSchema = z.object({
  pilotId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^AVL\d{4,}$/),
  email: z.email(),
  password: z.string().min(1).max(128),
  clientVersion: z.string().trim().min(1).max(32),
  instanceId: z.string().uuid(),
  clientProduct: z.enum(["AVLPILOT", "AVLXPILOT"]).default("AVLPILOT"),
  proofKey: dpopPublicJwkSchema.optional(),
});
export const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(40),
  countryCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/)
    .refine(isCountryCode, "Select a valid country."),
  preferredSimulator: z.enum([
    "msfs2024",
    "msfs2020",
    "xPlane11",
    "xPlane12",
    "prepar3Dv6",
  ]),
  bio: z.string().trim().max(240).nullable(),
});

type UserWithProfile = Prisma.UserGetPayload<{ include: { profile: true } }>;
type SessionWithUser = Prisma.SessionGetPayload<{
  include: { user: { include: { profile: true } } };
}>;

const simulatorToDatabase = {
  msfs2024: DatabaseSimulator.MSFS_2024,
  msfs2020: DatabaseSimulator.MSFS_2020,
  xPlane11: DatabaseSimulator.XPLANE_11,
  xPlane12: DatabaseSimulator.XPLANE_12,
  prepar3Dv6: DatabaseSimulator.PREPAR3D_V6,
} as const;

const simulatorFromDatabase = {
  [DatabaseSimulator.MSFS_2024]: "msfs2024",
  [DatabaseSimulator.MSFS_2020]: "msfs2020",
  [DatabaseSimulator.XPLANE_11]: "xPlane11",
  [DatabaseSimulator.XPLANE_12]: "xPlane12",
  [DatabaseSimulator.PREPAR3D_V6]: "prepar3Dv6",
} as const;

const accountStatusFromDatabase = {
  [DatabaseAccountStatus.PENDING]: "pending",
  [DatabaseAccountStatus.ACTIVE]: "active",
  [DatabaseAccountStatus.SUSPENDED]: "suspended",
  [DatabaseAccountStatus.DISABLED]: "disabled",
  [DatabaseAccountStatus.DELETED]: "deleted",
} as const;

function requireProfile(user: UserWithProfile) {
  if (!user.profile) {
    throw new HttpProblem(
      500,
      "Pilot profile unavailable",
      "The pilot profile is incomplete.",
    );
  }
  return user.profile;
}

export function toUserProfileDto(user: UserWithProfile): UserProfileDto {
  const profile = requireProfile(user);
  const pilotId = formatPilotId(profile.pilotNumber);
  return {
    id: user.id,
    pilotId,
    avatarUrl: profile.avatarUrl,
    realName: profile.realName,
    displayName: profile.displayName,
    email: user.email,
    countryCode: profile.countryCode,
    preferredSimulator: simulatorFromDatabase[profile.preferredSimulator],
    accountStatus: accountStatusFromDatabase[user.status],
    publicCallsign: pilotId,
    bio: profile.bio,
    simBriefIdentifier: profile.simBriefIdentifier,
    joinedAtUtc: profile.joinedAt.toISOString(),
    lastSeenAtUtc: profile.lastSeenAt.toISOString(),
    role:
      user.role === UserRole.STAFF_ADMIN
        ? "staffAdmin"
        : user.role === UserRole.SUPER_ADMIN
          ? "superAdmin"
          : user.role === UserRole.USER_ADMIN
            ? "userAdmin"
            : user.role === UserRole.CONTENT_EDITOR
              ? "contentEditor"
              : user.role === UserRole.SUPPORT_AGENT
                ? "supportAgent"
                : "pilot",
  };
}

export function toSessionDto(session: SessionWithUser): AuthSessionDto {
  const profile = requireProfile(session.user);
  return {
    sessionId: session.id,
    userId: session.userId,
    pilotId: formatPilotId(profile.pilotNumber),
    displayName: profile.displayName,
    email: session.user.email,
    rememberMe: session.rememberMe,
    issuedAtUtc: session.createdAt.toISOString(),
    expiresAtUtc: session.expiresAt.toISOString(),
  };
}

interface IssuedSession {
  accessToken: string;
  refreshToken: string;
  session: SessionWithUser;
}

async function issueSession(
  user: UserWithProfile,
  clientType: keyof typeof SessionClientType,
  rememberMe: boolean,
  ip: string,
  userAgent: string | null,
  client?: {
    version: string;
    instanceId: string;
    product: "AVLPILOT" | "AVLXPILOT";
    proofKeyThumbprint?: string;
  },
  transaction?: Prisma.TransactionClient,
): Promise<IssuedSession> {
  const profile = requireProfile(user);
  const refreshToken = createOpaqueToken();
  const refreshTokenHash = hashSecret(refreshToken);
  const sessionDuration =
    clientType === "AVLPILOT" || rememberMe ? 30 * 24 * HOUR : 8 * HOUR;
  const database = transaction ?? getDatabase();
  const createdSession = await database.session.create({
    data: {
      userId: user.id,
      clientType: SessionClientType[clientType],
      refreshTokenHash,
      rememberMe,
      expiresAt: new Date(Date.now() + sessionDuration),
      ipHash: hashSecret(`ip:${ip}`),
      userAgent: userAgent?.slice(0, 512) ?? null,
      clientVersion: client?.version ?? null,
      clientProduct: client?.product ?? "AVLPILOT",
      clientInstanceHash: client
        ? hashSecret(`instance:${client.instanceId}`)
        : null,
      proofKeyThumbprint: client?.proofKeyThumbprint ?? null,
      refreshTokens: { create: { tokenHash: refreshTokenHash } },
    },
  });
  const session = await database.session.findUniqueOrThrow({
    where: { id: createdSession.id },
    include: { user: { include: { profile: true } } },
  });
  const accessToken = await createAccessToken({
    userId: user.id,
    sessionId: session.id,
    pilotId: formatPilotId(profile.pilotNumber),
    audience: clientType === "WEB" ? "web" : "avlpilot",
    ...(client?.proofKeyThumbprint
      ? { proofKeyThumbprint: client.proofKeyThumbprint }
      : {}),
  });
  return { accessToken, refreshToken, session };
}

export async function registerUser(
  input: z.infer<typeof registerRequestSchema>,
  ip: string,
): Promise<RegistrationResultDto> {
  return createRegistrationApplication(input, ip);
}

export async function verifyEmailAddress(
  token: string,
  ip: string,
): Promise<RegistrationResultDto> {
  requireEmailDelivery();
  const registrationResult = await verifyRegistrationEmail(token, ip);
  if (registrationResult) return registrationResult;
  await enforceRateLimit("verify:ip", ip, 10, FIFTEEN_MINUTES);
  const database = getDatabase();
  const tokenHash = hashSecret(token);
  const now = new Date();
  const record = await database.$transaction(async (transaction) => {
    const candidate = await transaction.emailVerificationToken.findUnique({
      where: { tokenHash },
    });
    if (!candidate) return null;
    const consumed = await transaction.emailVerificationToken.updateMany({
      where: {
        id: candidate.id,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) return null;
    await transaction.user.update({
      where: { id: candidate.userId },
      data: { status: DatabaseAccountStatus.ACTIVE, emailVerifiedAt: now },
    });
    return candidate;
  });
  if (!record) {
    throw new HttpProblem(
      400,
      "Verification link invalid",
      "This verification link is invalid or has expired.",
    );
  }
  await writeAudit({
    event: "EMAIL_VERIFIED",
    outcome: "SUCCESS",
    userId: record.userId,
    ip,
  });
  const profile = await database.pilotProfile.findUnique({
    where: { userId: record.userId },
  });
  return {
    accepted: true,
    email: "verified",
    status: "active",
    ...(profile ? { pilotId: formatPilotId(profile.pilotNumber) } : {}),
    verificationRequired: false,
    message: "Your AVL Network account is active and ready to sign in.",
  };
}

export async function resendVerification(
  emailInput: string,
  ip: string,
): Promise<void> {
  requireEmailDelivery();
  const email = normalizeEmail(emailInput);
  await Promise.all([
    enforceRateLimit("verification-resend:email", email, 3, HOUR),
    enforceRateLimit("verification-resend:ip", ip, 10, HOUR),
  ]);
  if (await resendRegistrationVerification(email, ip)) return;
  const database = getDatabase();
  const user = await database.user.findUnique({ where: { email } });
  if (
    !user ||
    user.emailVerifiedAt ||
    user.status !== DatabaseAccountStatus.PENDING
  )
    return;
  const token = createOpaqueToken();
  const now = new Date();
  await database.$transaction([
    database.emailVerificationToken.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: now },
    }),
    database.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash: hashSecret(token),
        expiresAt: new Date(now.getTime() + 24 * HOUR),
      },
    }),
  ]);
  await deliverTransactionalEmail("verification", user.id, ip, () =>
    getMailService().sendVerificationEmail(email, token),
  );
  await writeAudit({
    event: "EMAIL_VERIFICATION_REISSUED",
    outcome: "SUCCESS",
    userId: user.id,
    ip,
  });
}

export async function loginUser(
  input: z.infer<typeof loginRequestSchema>,
  clientType: keyof typeof SessionClientType,
  ip: string,
  userAgent: string | null,
  desktop?: {
    pilotId: string;
    clientVersion: string;
    instanceId: string;
    clientProduct?: "AVLPILOT" | "AVLXPILOT";
    proofKeyThumbprint?: string;
  },
): Promise<{ result: AuthResultDto; issued: IssuedSession }> {
  const email = normalizeEmail(input.email);
  await Promise.all([
    enforceRateLimit(
      `${clientType.toLowerCase()}:login:identity`,
      `${email}:${ip}`,
      10,
      FIFTEEN_MINUTES,
    ),
    enforceRateLimit(
      `${clientType.toLowerCase()}:login:ip`,
      ip,
      50,
      FIFTEEN_MINUTES,
    ),
    enforceRateLimit(
      `${clientType.toLowerCase()}:login:account`,
      email,
      25,
      FIFTEEN_MINUTES,
    ),
  ]);
  const database = getDatabase();
  const user = await database.user.findUnique({
    where: { email },
    include: { profile: true },
  });
  if (!(await passwordMatches(user?.passwordHash ?? null, input.password))) {
    await writeAudit({
      event: "LOGIN_FAILED",
      outcome: "FAILURE",
      ...(user ? { userId: user.id } : {}),
      ip,
    });
    throw new HttpProblem(
      401,
      "Sign-in failed",
      "The email address or password is incorrect.",
      {
        credentials: ["Check your email address and password."],
      },
    );
  }
  if (
    desktop &&
    user &&
    formatPilotId(requireProfile(user).pilotNumber) !== desktop.pilotId
  ) {
    await writeAudit({
      event: "LOGIN_FAILED",
      outcome: "FAILURE",
      userId: user.id,
      ip,
    });
    throw new HttpProblem(
      401,
      "Sign-in failed",
      "The Pilot ID, email address, or password is incorrect.",
      { credentials: ["Check your Pilot ID, email address, and password."] },
      undefined,
      { code: "invalid_credentials" },
    );
  }
  if (!user?.emailVerifiedAt || user.status === DatabaseAccountStatus.PENDING) {
    await writeAudit({
      event: "LOGIN_DENIED_UNVERIFIED",
      outcome: "DENIED",
      ...(user ? { userId: user.id } : {}),
      ip,
    });
    throw new HttpProblem(
      403,
      "Email verification required",
      "Verify your email address before signing in.",
    );
  }
  if (user.status !== DatabaseAccountStatus.ACTIVE) {
    await writeAudit({
      event: "LOGIN_DENIED_STATUS",
      outcome: "DENIED",
      userId: user.id,
      ip,
    });
    throw new HttpProblem(
      403,
      "Account unavailable",
      "This account cannot sign in.",
    );
  }
  const activeBan = await database.ban.findFirst({
    where: {
      userId: user.id,
      scope:
        clientType === "AVLPILOT"
          ? { in: [BanScope.ACCOUNT, BanScope.NETWORK] }
          : BanScope.ACCOUNT,
      revokedAt: null,
      startsAt: { lte: new Date() },
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
  });
  if (activeBan || user.deletedAt) {
    await writeAudit({
      event: "LOGIN_DENIED_BAN",
      outcome: "DENIED",
      userId: user.id,
      ip,
    });
    throw new HttpProblem(
      403,
      "Account unavailable",
      "This account cannot sign in.",
      undefined,
      undefined,
      { code: "account_unavailable" },
    );
  }
  const clientMetadata = desktop
    ? {
        version: desktop.clientVersion,
        instanceId: desktop.instanceId,
        product: desktop.clientProduct ?? "AVLPILOT",
        ...(desktop.proofKeyThumbprint
          ? { proofKeyThumbprint: desktop.proofKeyThumbprint }
          : {}),
      }
    : undefined;
  let refreshedUser: UserWithProfile;
  let issued: IssuedSession;
  if (clientType === "AVLPILOT") {
    const releaseLock = await acquireAvlpilotSessionLock(user.id);
    try {
      if (await activeSessionForUser(user.id)) {
        throw new HttpProblem(
          409,
          "AVLpilot session active",
          "Disconnect the active network flight before signing in on another AVLpilot instance.",
          undefined,
          undefined,
          { code: "active_network_session" },
        );
      }
      ({ issued, refreshedUser } = await database.$transaction(
        async (transaction) => {
          await transaction.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
          const sessions = await transaction.session.findMany({
            where: {
              userId: user.id,
              clientType: SessionClientType.AVLPILOT,
              revokedAt: null,
              expiresAt: { gt: new Date() },
            },
            select: { id: true },
          });
          const ids = sessions.map((session) => session.id);
          if (ids.length) {
            await transaction.session.updateMany({
              where: { id: { in: ids } },
              data: {
                revokedAt: new Date(),
                revokeReason: "replaced-by-new-login",
              },
            });
            await transaction.sessionRefreshToken.updateMany({
              where: {
                sessionId: { in: ids },
                status: RefreshTokenStatus.CURRENT,
              },
              data: { status: RefreshTokenStatus.REVOKED },
            });
          }
          await transaction.pilotProfile.update({
            where: { userId: user.id },
            data: { lastSeenAt: new Date() },
          });
          const lockedUser = await transaction.user.findUniqueOrThrow({
            where: { id: user.id },
            include: { profile: true },
          });
          return {
            refreshedUser: lockedUser,
            issued: await issueSession(
              lockedUser,
              clientType,
              false,
              ip,
              userAgent,
              clientMetadata,
              transaction,
            ),
          };
        },
      ));
    } finally {
      await releaseLock();
    }
  } else {
    await database.pilotProfile.update({
      where: { userId: user.id },
      data: { lastSeenAt: new Date() },
    });
    refreshedUser = await database.user.findUniqueOrThrow({
      where: { id: user.id },
      include: { profile: true },
    });
    issued = await issueSession(
      refreshedUser,
      clientType,
      input.rememberMe,
      ip,
      userAgent,
      clientMetadata,
    );
  }
  await writeAudit({
    event: "LOGIN_SUCCEEDED",
    outcome: "SUCCESS",
    userId: user.id,
    sessionId: issued.session.id,
    ip,
    metadata: { clientType },
  });
  await recordAuthenticatedUserRiskSignals({
    userId: user.id,
    email: user.email,
    realName: requireProfile(user).realName,
    ip,
    ...(desktop?.proofKeyThumbprint
      ? { dpopThumbprint: desktop.proofKeyThumbprint }
      : {}),
  }).catch(() => undefined);
  return {
    result: {
      session: toSessionDto(issued.session),
      user: toUserProfileDto(refreshedUser),
    },
    issued,
  };
}

export async function refreshUserSession(
  refreshToken: string,
  clientType: keyof typeof SessionClientType,
  ip: string,
  desktop?: {
    clientVersion: string;
    instanceId: string;
    clientProduct?: "AVLPILOT" | "AVLXPILOT";
  },
  proofRequest?: Request,
): Promise<IssuedSession> {
  await enforceRateLimit(
    `${clientType.toLowerCase()}:refresh:ip`,
    ip,
    120,
    FIFTEEN_MINUTES,
  );
  const database = getDatabase();
  const tokenHash = hashSecret(refreshToken);
  const tokenRecord = await database.sessionRefreshToken.findUnique({
    where: { tokenHash },
    include: {
      session: { include: { user: { include: { profile: true } } } },
    },
  });
  const session = tokenRecord?.session;
  if (!session || session.clientType !== SessionClientType[clientType])
    throw new HttpProblem(
      401,
      "Session unavailable",
      "Sign in again to continue.",
    );
  const proofKeyThumbprint = session.proofKeyThumbprint ?? undefined;
  if (proofKeyThumbprint) {
    if (!proofRequest)
      throw new HttpProblem(
        401,
        "Client proof required",
        "Restart AVLpilot and sign in again.",
      );
    await verifyDpopProof(proofRequest, proofKeyThumbprint);
  }
  await enforceRateLimit(
    "session:refresh",
    `${session.id}:${ip}`,
    60,
    FIFTEEN_MINUTES,
  );
  if (tokenRecord.status !== RefreshTokenStatus.CURRENT) {
    await database.$transaction([
      database.session.update({
        where: { id: session.id },
        data: { revokedAt: new Date(), revokeReason: "refresh-token-reuse" },
      }),
      database.sessionRefreshToken.updateMany({
        where: { sessionId: session.id, status: RefreshTokenStatus.CURRENT },
        data: { status: RefreshTokenStatus.REVOKED },
      }),
    ]);
    await writeAudit({
      event: "REFRESH_TOKEN_REUSED",
      outcome: "DENIED",
      userId: session.userId,
      sessionId: session.id,
      ip,
    });
    throw new HttpProblem(401, "Session revoked", "Sign in again to continue.");
  }
  if (
    session.revokedAt ||
    session.expiresAt <= new Date() ||
    session.user.status !== DatabaseAccountStatus.ACTIVE ||
    !session.user.emailVerifiedAt ||
    session.user.deletedAt
  ) {
    throw new HttpProblem(401, "Session expired", "Sign in again to continue.");
  }
  const activeBan = await database.ban.findFirst({
    where: {
      userId: session.userId,
      scope:
        session.clientType === SessionClientType.AVLPILOT
          ? { in: [BanScope.ACCOUNT, BanScope.NETWORK] }
          : BanScope.ACCOUNT,
      revokedAt: null,
      startsAt: { lte: new Date() },
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    select: { id: true },
  });
  if (activeBan) {
    throw new HttpProblem(
      403,
      "Account unavailable",
      "This account cannot access AVL Network.",
      undefined,
      undefined,
      { code: "account_banned" },
    );
  }
  const nextClientInstanceHash = desktop
    ? hashSecret(`instance:${desktop.instanceId}`)
    : session.clientInstanceHash;
  if (
    desktop &&
    session.clientProduct !== (desktop.clientProduct ?? "AVLPILOT")
  ) {
    throw new HttpProblem(
      403,
      "Client identity rejected",
      "Sign in again before using a different client product.",
      undefined,
      undefined,
      { code: "client_product_mismatch" },
    );
  }
  if (
    desktop &&
    session.clientInstanceHash &&
    session.clientInstanceHash !== nextClientInstanceHash
  ) {
    throw new HttpProblem(
      403,
      "Client identity rejected",
      "Sign in again before using this installation.",
      undefined,
      undefined,
      { code: "client_identity_mismatch" },
    );
  }
  const nextRefreshToken = createOpaqueToken();
  const nextHash = hashSecret(nextRefreshToken);
  try {
    await database.$transaction(async (transaction) => {
      const consumed = await transaction.sessionRefreshToken.updateMany({
        where: { id: tokenRecord.id, status: RefreshTokenStatus.CURRENT },
        data: { status: RefreshTokenStatus.USED, usedAt: new Date() },
      });
      if (consumed.count !== 1) throw new Error("REFRESH_TOKEN_REUSED");
      await transaction.session.update({
        where: { id: session.id },
        data: {
          previousRefreshTokenHash: session.refreshTokenHash,
          refreshTokenHash: nextHash,
          lastRefreshedAt: new Date(),
          ipHash: hashSecret(`ip:${ip}`),
          clientVersion: desktop?.clientVersion ?? session.clientVersion,
          clientInstanceHash: nextClientInstanceHash,
        },
      });
      await transaction.sessionRefreshToken.create({
        data: { sessionId: session.id, tokenHash: nextHash },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "REFRESH_TOKEN_REUSED") {
      await revokeSession(session.id, "refresh-token-reuse", ip);
      throw new HttpProblem(
        401,
        "Session revoked",
        "Sign in again to continue.",
      );
    }
    throw error;
  }
  const updated = await database.session.findUniqueOrThrow({
    where: { id: session.id },
    include: { user: { include: { profile: true } } },
  });
  const accessToken = await createAccessToken({
    userId: updated.userId,
    sessionId: updated.id,
    pilotId: formatPilotId(requireProfile(updated.user).pilotNumber),
    audience: clientType === "WEB" ? "web" : "avlpilot",
    ...(proofKeyThumbprint ? { proofKeyThumbprint } : {}),
  });
  await writeAudit({
    event: "SESSION_REFRESHED",
    outcome: "SUCCESS",
    userId: updated.userId,
    sessionId: updated.id,
    ip,
  });
  return { accessToken, refreshToken: nextRefreshToken, session: updated };
}

function readCookie(request: Request, name: string): string | null {
  const cookie = request.headers.get("cookie") ?? "";
  for (const pair of cookie.split(";")) {
    const [key, ...value] = pair.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

export interface AuthenticatedRequest {
  session: SessionWithUser;
  user: UserWithProfile;
  source: "cookie" | "bearer";
}

export async function authenticateRequest(
  request: Request,
  audiences: readonly ("web" | "avlpilot")[] = ["web", "avlpilot"],
): Promise<AuthenticatedRequest> {
  const authorization = request.headers.get("authorization");
  const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const token = bearer ?? readCookie(request, ACCESS_COOKIE);
  if (!token)
    throw new HttpProblem(
      401,
      "Authentication required",
      "Sign in to continue.",
    );
  let claims;
  try {
    claims = await verifyAccessToken(token, audiences);
  } catch {
    throw new HttpProblem(
      401,
      "Session expired",
      "Refresh the session or sign in again.",
    );
  }
  const session = await getDatabase().session.findUnique({
    where: { id: claims.sessionId },
    include: { user: { include: { profile: true } } },
  });
  if (
    !session ||
    session.userId !== claims.userId ||
    session.revokedAt ||
    session.expiresAt <= new Date() ||
    session.user.status !== DatabaseAccountStatus.ACTIVE ||
    !session.user.emailVerifiedAt ||
    session.user.deletedAt ||
    formatPilotId(requireProfile(session.user).pilotNumber) !== claims.pilotId
  ) {
    throw new HttpProblem(
      401,
      "Authentication required",
      "Sign in to continue.",
    );
  }
  if (bearer) {
    const proofKeyThumbprint = session.proofKeyThumbprint ?? undefined;
    if (proofKeyThumbprint) {
      if (claims.proofKeyThumbprint !== proofKeyThumbprint)
        throw new HttpProblem(
          401,
          "Client proof rejected",
          "Restart AVLpilot and sign in again.",
        );
      await verifyDpopProof(request, proofKeyThumbprint, bearer);
    }
  }
  const activeBan = await getDatabase().ban.findFirst({
    where: {
      userId: session.userId,
      scope:
        session.clientType === SessionClientType.AVLPILOT
          ? { in: [BanScope.ACCOUNT, BanScope.NETWORK] }
          : BanScope.ACCOUNT,
      revokedAt: null,
      startsAt: { lte: new Date() },
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    select: { id: true },
  });
  if (activeBan) {
    throw new HttpProblem(
      403,
      "Account unavailable",
      "This account cannot access AVL Network.",
      undefined,
      undefined,
      { code: "account_banned" },
    );
  }
  return { session, user: session.user, source: bearer ? "bearer" : "cookie" };
}

export async function requireAdmin(
  request: Request,
  permission: AdminPermission = "admin.access",
): Promise<AuthenticatedRequest> {
  const auth = await authenticateRequest(request, ["web"]);
  if (!hasAdminPermission(auth.user.role, permission)) {
    await writeAudit({
      event: "ADMIN_ACCESS_DENIED",
      outcome: "DENIED",
      userId: auth.user.id,
      sessionId: auth.session.id,
    });
    throw new HttpProblem(
      403,
      "Administrator access required",
      "This account is not authorized to manage AVL Network content.",
    );
  }
  return auth;
}

export async function requireAdminMutation(
  request: Request,
  permission: AdminPermission = "admin.access",
) {
  const auth = await requireAdmin(request, permission);
  await enforceRateLimit("admin:mutation", auth.user.id, 120, FIFTEEN_MINUTES, {
    event: "ADMIN_RATE_LIMITED",
    userId: auth.user.id,
    sessionId: auth.session.id,
  });
  return auth;
}

export async function revokeSession(
  sessionId: string,
  reason: string,
  ip: string,
): Promise<void> {
  const database = getDatabase();
  const session = await database.session.findUnique({
    where: { id: sessionId },
  });
  if (!session || session.revokedAt) return;
  await database.$transaction([
    database.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date(), revokeReason: reason },
    }),
    database.sessionRefreshToken.updateMany({
      where: { sessionId, status: RefreshTokenStatus.CURRENT },
      data: { status: RefreshTokenStatus.REVOKED },
    }),
  ]);
  await writeAudit({
    event: "SESSION_REVOKED",
    outcome: "SUCCESS",
    userId: session.userId,
    sessionId,
    ip,
    metadata: { reason },
  });
}

export async function revokeRefreshSession(
  refreshToken: string,
  clientType: keyof typeof SessionClientType,
  ip: string,
  proofRequest?: Request,
): Promise<void> {
  const database = getDatabase();
  const tokenHash = hashSecret(refreshToken);
  const session = await database.session.findFirst({
    where: {
      clientType: SessionClientType[clientType],
      refreshTokens: { some: { tokenHash } },
    },
  });
  if (!session) return;
  if (clientType === "AVLPILOT") {
    const proofKeyThumbprint = session.proofKeyThumbprint;
    if (proofKeyThumbprint) {
      if (!proofRequest)
        throw new HttpProblem(
          401,
          "Client proof required",
          "Restart AVLpilot and sign in again.",
        );
      await verifyDpopProof(proofRequest, proofKeyThumbprint);
    }
  }
  await revokeSession(session.id, "logout", ip);
  if (clientType === "AVLPILOT") {
    const networkSessionId = await activeSessionForUser(session.userId);
    if (networkSessionId) {
      const live = await getLiveSession(networkSessionId);
      if (live?.authSessionId === session.id) {
        const ended = await endNetworkSession(networkSessionId, "logout");
        if (ended) {
          const { persistEndedSession } = await import("./network");
          await persistEndedSession(ended, "logout");
        }
      }
    }
  }
}

export async function requestPasswordReset(
  emailInput: string,
  ip: string,
): Promise<void> {
  requireEmailDelivery();
  const email = normalizeEmail(emailInput);
  await Promise.all([
    enforceRateLimit("password-reset:email", email, 3, HOUR),
    enforceRateLimit("password-reset:ip", ip, 10, HOUR),
  ]);
  const database = getDatabase();
  const user = await database.user.findUnique({ where: { email } });
  if (
    !user ||
    !user.emailVerifiedAt ||
    user.status !== DatabaseAccountStatus.ACTIVE
  )
    return;
  const token = createOpaqueToken();
  const now = new Date();
  await database.$transaction([
    database.passwordResetToken.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: now },
    }),
    database.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashSecret(token),
        expiresAt: new Date(now.getTime() + HOUR),
      },
    }),
  ]);
  await deliverTransactionalEmail("password-reset", user.id, ip, () =>
    getMailService().sendPasswordResetEmail(email, token),
  );
  await writeAudit({
    event: "PASSWORD_RESET_REQUESTED",
    outcome: "SUCCESS",
    userId: user.id,
    ip,
  });
}

export async function requestPilotIdReminder(
  input: z.infer<typeof pilotIdReminderRequestSchema>,
  ip: string,
): Promise<void> {
  requireEmailDelivery();
  const email = normalizeEmail(input.email);
  await Promise.all([
    enforceRateLimit("pilot-id-reminder:email", email, 3, HOUR),
    enforceRateLimit("pilot-id-reminder:ip", ip, 10, HOUR),
  ]);

  const user = await getDatabase().user.findUnique({
    where: { email },
    include: { profile: true },
  });
  const passwordIsValid = await passwordMatches(
    user?.passwordHash ?? null,
    input.password,
  );
  const eligible = Boolean(
    passwordIsValid &&
    user?.status === DatabaseAccountStatus.ACTIVE &&
    user.emailVerifiedAt &&
    user.profile,
  );

  const profile = user?.profile;
  if (!eligible || !user || !profile) {
    await writeAudit({
      event: "PILOT_ID_REMINDER_REJECTED",
      outcome: "FAILURE",
      ip,
    });
    return;
  }

  await deliverTransactionalEmail("pilot-id-reminder", user.id, ip, () =>
    getMailService().sendPilotIdReminderEmail(
      email,
      formatPilotId(profile.pilotNumber),
    ),
  );
  await writeAudit({
    event: "PILOT_ID_REMINDER_REQUESTED",
    outcome: "SUCCESS",
    userId: user.id,
    ip,
  });
}

export async function confirmPasswordReset(
  token: string,
  password: string,
  ip: string,
): Promise<void> {
  requireEmailDelivery();
  await enforceRateLimit("password-reset-confirm:ip", ip, 10, FIFTEEN_MINUTES);
  const database = getDatabase();
  const now = new Date();
  const passwordHash = await hashPassword(password);
  const record = await database.$transaction(async (transaction) => {
    const candidate = await transaction.passwordResetToken.findUnique({
      where: { tokenHash: hashSecret(token) },
    });
    if (!candidate) return null;
    const consumed = await transaction.passwordResetToken.updateMany({
      where: {
        id: candidate.id,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) return null;
    await transaction.user.update({
      where: { id: candidate.userId },
      data: { passwordHash, passwordChangedAt: now },
    });
    await transaction.session.updateMany({
      where: { userId: candidate.userId, revokedAt: null },
      data: { revokedAt: now, revokeReason: "password-reset" },
    });
    return candidate;
  });
  if (!record) {
    throw new HttpProblem(
      400,
      "Reset link invalid",
      "This password reset link is invalid or has expired.",
    );
  }
  await writeAudit({
    event: "PASSWORD_RESET_COMPLETED",
    outcome: "SUCCESS",
    userId: record.userId,
    ip,
  });
}

export async function changePassword(
  auth: AuthenticatedRequest,
  currentPassword: string,
  newPassword: string,
  ip: string,
): Promise<{ result: ChangePasswordResultDto; issued: IssuedSession }> {
  if (!(await passwordMatches(auth.user.passwordHash, currentPassword))) {
    throw new HttpProblem(
      400,
      "Password change failed",
      "The current password is incorrect.",
      {
        currentPassword: ["Enter your current password."],
      },
    );
  }
  const database = getDatabase();
  const now = new Date();
  await database.$transaction([
    database.user.update({
      where: { id: auth.user.id },
      data: {
        passwordHash: await hashPassword(newPassword),
        passwordChangedAt: now,
      },
    }),
    database.session.updateMany({
      where: {
        userId: auth.user.id,
        id: { not: auth.session.id },
        revokedAt: null,
      },
      data: { revokedAt: now, revokeReason: "password-changed" },
    }),
  ]);
  const issued = await refreshUserSessionForKnownSession(auth.session, ip);
  await writeAudit({
    event: "PASSWORD_CHANGED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    ip,
  });
  return { result: { changed: true, changedAtUtc: now.toISOString() }, issued };
}

async function refreshUserSessionForKnownSession(
  session: SessionWithUser,
  ip: string,
): Promise<IssuedSession> {
  const refreshToken = createOpaqueToken();
  const hash = hashSecret(refreshToken);
  const updated = await getDatabase().$transaction(async (transaction) => {
    await transaction.sessionRefreshToken.updateMany({
      where: { sessionId: session.id, status: RefreshTokenStatus.CURRENT },
      data: { status: RefreshTokenStatus.USED, usedAt: new Date() },
    });
    await transaction.sessionRefreshToken.create({
      data: { sessionId: session.id, tokenHash: hash },
    });
    return transaction.session.update({
      where: { id: session.id },
      data: {
        previousRefreshTokenHash: session.refreshTokenHash,
        refreshTokenHash: hash,
        lastRefreshedAt: new Date(),
        ipHash: hashSecret(`ip:${ip}`),
      },
      include: { user: { include: { profile: true } } },
    });
  });
  return {
    refreshToken,
    session: updated,
    accessToken: await createAccessToken({
      userId: updated.userId,
      sessionId: updated.id,
      pilotId: formatPilotId(requireProfile(updated.user).pilotNumber),
      audience:
        updated.clientType === SessionClientType.WEB ? "web" : "avlpilot",
    }),
  };
}

export async function updateCurrentProfile(
  auth: AuthenticatedRequest,
  input: z.infer<typeof profileUpdateSchema>,
): Promise<UserProfileDto> {
  const database = getDatabase();
  const currentSimulator = requireProfile(auth.user).preferredSimulator;
  const requestedSimulator = simulatorToDatabase[input.preferredSimulator];
  if (
    requestedSimulator === DatabaseSimulator.PREPAR3D_V6 &&
    requestedSimulator !== currentSimulator
  ) {
    throw new HttpProblem(
      400,
      "Simulator unavailable",
      "Prepar3D v6 is preserved only for existing legacy profiles. Select Microsoft Flight Simulator 2020/2024 or X-Plane 11/12.",
    );
  }
  await database.pilotProfile.update({
    where: { userId: auth.user.id },
    data: {
      displayName: input.displayName.normalize("NFKC"),
      countryCode: input.countryCode.toUpperCase(),
      preferredSimulator: simulatorToDatabase[input.preferredSimulator],
      bio: input.bio || null,
    },
  });
  const user = await database.user.findUniqueOrThrow({
    where: { id: auth.user.id },
    include: { profile: true },
  });
  await writeAudit({
    event: "PROFILE_UPDATED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
  });
  return toUserProfileDto(user);
}

export function setWebSessionCookies(
  response: NextResponse,
  issued: IssuedSession,
): void {
  const secure = getServerEnvironment().nodeEnv === "production";
  response.cookies.set(ACCESS_COOKIE, issued.accessToken, {
    httpOnly: true,
    sameSite: "strict",
    secure,
    path: "/",
    maxAge: accessTokenLifetimeSeconds,
    priority: "high",
  });
  response.cookies.set(REFRESH_COOKIE, issued.refreshToken, {
    httpOnly: true,
    sameSite: "strict",
    secure,
    path: "/",
    ...(issued.session.rememberMe ? { expires: issued.session.expiresAt } : {}),
    priority: "high",
  });
}

export function clearWebSessionCookies(response: NextResponse): void {
  const secure = getServerEnvironment().nodeEnv === "production";
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      sameSite: "strict",
      secure,
      path: "/",
      maxAge: 0,
    });
  }
}

export function readRefreshCookie(request: Request): string | null {
  return readCookie(request, REFRESH_COOKIE);
}

export function sessionResult(issued: IssuedSession): AuthResultDto {
  return {
    session: toSessionDto(issued.session),
    user: toUserProfileDto(issued.session.user),
  };
}

export function tokenPairResult(issued: IssuedSession): TokenPairDto {
  return {
    tokenType: "Bearer",
    accessToken: issued.accessToken,
    expiresInSeconds: accessTokenLifetimeSeconds,
    refreshToken: issued.refreshToken,
    refreshExpiresAtUtc: issued.session.expiresAt.toISOString(),
    session: toSessionDto(issued.session),
    user: toUserProfileDto(issued.session.user),
  };
}
