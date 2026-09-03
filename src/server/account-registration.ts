import "server-only";

import { randomUUID } from "node:crypto";

import type { RegistrationResultDto } from "@/contracts";
import {
  AccountStatus,
  RegistrationApplicationStatus,
  ReviewCaseStatus,
} from "@/generated/prisma/client";

import {
  ACCOUNT_RISK_POLICY_VERSION,
  acquireRegistrationRiskLock,
  assessRegistrationRisk,
  evaluateAccountRiskDecision,
  type VerifiedRegistrationDevice,
} from "./account-risk";
import { appendAccountReviewEvent } from "./account-review-audit";
import { writeAudit } from "./audit";
import { getDatabase } from "./db";
import { isDisposableEmail } from "./disposable-email";
import { getMailService, isEmailDeliveryEnabled } from "./mail";
import { enforceRateLimit } from "./rate-limit";
import {
  type RegistrationDeviceProof,
  verifyRegistrationDeviceProof,
} from "./registration-device";
import {
  createOpaqueToken,
  formatPilotId,
  hashPassword,
  hashSecret,
  normalizeEmail,
} from "./security";
import { HttpProblem } from "./http";

const HOUR = 60 * 60 * 1_000;
const DAY = 24 * HOUR;
const GENERIC_REGISTRATION_MESSAGE =
  "If the registration can proceed, check the supplied email address for the next step.";

type RegistrationInput = {
  realName: string;
  displayName: string;
  email: string;
  password: string;
  countryCode: string;
  preferredSimulator: RegistrationSimulator;
  acceptRules: true;
  deviceProof?: RegistrationDeviceProof | undefined;
};

// Only values present in the database Simulator enum may be mapped here.
const simulatorToDatabase = {
  msfs2024: "MSFS_2024",
  msfs2020: "MSFS_2020",
  xPlane11: "XPLANE_11",
  xPlane12: "XPLANE_12",
  prepar3Dv6: "PREPAR3D_V6",
} as const;

type RegistrationSimulator = keyof typeof simulatorToDatabase;

function genericRegistrationResult(email: string): RegistrationResultDto {
  return {
    accepted: true,
    email,
    status: "verification_required",
    verificationRequired: true,
    message: GENERIC_REGISTRATION_MESSAGE,
  };
}

async function sendApplicationVerification(
  applicationId: string,
  email: string,
  token: string,
  ip: string,
) {
  try {
    await enforceRateLimit("mail-provider:global", "resend-team", 4, 1_000);
    await getMailService().sendVerificationEmail(email, token);
  } catch {
    await writeAudit({
      event: "REGISTRATION_EMAIL_DELIVERY_FAILED",
      outcome: "FAILURE",
      ip,
      metadata: { applicationId },
    }).catch(() => undefined);
  }
}

export async function createRegistrationApplication(
  input: RegistrationInput,
  ip: string,
): Promise<RegistrationResultDto> {
  const email = normalizeEmail(input.email);
  await Promise.all([
    enforceRateLimit("register:email", email, 3, HOUR),
    enforceRateLimit("register:ip", ip, 5, HOUR),
  ]);
  if (await isDisposableEmail(email)) {
    throw new HttpProblem(
      422,
      "Email provider unavailable",
      "Use a permanent email provider for an AVL Network account.",
      { email: ["Disposable email providers are not accepted."] },
      undefined,
      { code: "disposable_email_rejected" },
    );
  }

  const device = await verifyRegistrationDeviceProof(input.deviceProof, input);
  const releaseRiskLock = await acquireRegistrationRiskLock({ ip, device });
  try {
    return await createRegistrationApplicationLocked(input, ip, email, device);
  } finally {
    await releaseRiskLock();
  }
}

async function reissuePendingRegistrationVerification(
  applicationId: string,
  email: string,
  input: RegistrationInput,
  passwordHash: string,
  ip: string,
): Promise<void> {
  const token = createOpaqueToken();
  const now = new Date();
  await getDatabase().$transaction(async (transaction) => {
    await transaction.registrationApplication.update({
      where: { id: applicationId },
      data: {
        passwordHash,
        realName: input.realName.trim().normalize("NFKC"),
        displayName: input.displayName.trim().normalize("NFKC"),
        countryCode: input.countryCode.toUpperCase(),
        preferredSimulator: simulatorToDatabase[input.preferredSimulator],
        rulesAcceptedAt: now,
        expiresAt: new Date(now.getTime() + 30 * DAY),
      },
    });
    await transaction.registrationVerificationToken.updateMany({
      where: { applicationId, consumedAt: null },
      data: { consumedAt: now },
    });
    await transaction.registrationVerificationToken.create({
      data: {
        applicationId,
        tokenHash: hashSecret(token),
        expiresAt: new Date(now.getTime() + DAY),
      },
    });
    await writeAudit(
      {
        event: "REGISTRATION_VERIFICATION_REISSUED",
        outcome: "SUCCESS",
        ip,
        metadata: {
          applicationId,
          reason: "reregister-while-pending",
        },
      },
      transaction,
    );
  });
  await sendApplicationVerification(applicationId, email, token, ip);
}

async function createRegistrationApplicationLocked(
  input: RegistrationInput,
  ip: string,
  email: string,
  device: VerifiedRegistrationDevice | null,
): Promise<RegistrationResultDto> {
  // Hash before existence checks to keep the externally visible path close to
  // the cost of a new registration and reduce account-enumeration timing.
  const passwordHash = await hashPassword(input.password);
  const database = getDatabase();
  const [existingUser, existingApplication] = await Promise.all([
    database.user.findUnique({ where: { email }, select: { id: true } }),
    database.registrationApplication.findUnique({
      where: { email },
      select: { id: true, status: true, emailVerifiedAt: true },
    }),
  ]);
  if (existingUser) {
    await writeAudit({
      event: "REGISTRATION_GENERIC_ACCEPTED",
      outcome: "SUCCESS",
      ip,
      metadata: { reason: "identity-already-known", kind: "user" },
    });
    return genericRegistrationResult(email);
  }
  if (
    existingApplication?.status ===
    RegistrationApplicationStatus.PENDING_VERIFICATION
  ) {
    await reissuePendingRegistrationVerification(
      existingApplication.id,
      email,
      input,
      passwordHash,
      ip,
    );
    return genericRegistrationResult(email);
  }
  if (existingApplication) {
    await writeAudit({
      event: "REGISTRATION_GENERIC_ACCEPTED",
      outcome: "SUCCESS",
      ip,
      metadata: {
        reason: "identity-already-known",
        kind: "application",
        status: existingApplication.status,
      },
    });
    return genericRegistrationResult(email);
  }

  const applicationId = randomUUID();
  const assessment = await assessRegistrationRisk({
    applicationId,
    email,
    realName: input.realName,
    ip,
    device,
  });
  const verificationRequired = isEmailDeliveryEnabled();
  const verificationToken = verificationRequired ? createOpaqueToken() : null;
  const now = new Date();
  const reviewCaseId = assessment.monitor ? randomUUID() : null;
  try {
    await database.$transaction(async (transaction) => {
      await transaction.registrationApplication.create({
        data: {
          id: applicationId,
          email,
          passwordHash,
          realName: input.realName.trim().normalize("NFKC"),
          displayName: input.displayName.trim().normalize("NFKC"),
          countryCode: input.countryCode.toUpperCase(),
          preferredSimulator: simulatorToDatabase[input.preferredSimulator],
          rulesAcceptedAt: now,
          riskScore: assessment.score,
          riskPolicyVersion: ACCOUNT_RISK_POLICY_VERSION,
          riskFamilies: assessment.families,
          expiresAt: new Date(now.getTime() + 30 * DAY),
        },
      });
      const createdSignals = [];
      for (const signal of assessment.signals) {
        createdSignals.push(
          await transaction.riskSignal.create({
            data: { ...signal, reviewHold: assessment.monitor },
          }),
        );
      }
      if (verificationToken) {
        await transaction.registrationVerificationToken.create({
          data: {
            applicationId,
            tokenHash: hashSecret(verificationToken),
            expiresAt: new Date(now.getTime() + DAY),
          },
        });
      }
      if (reviewCaseId) {
        const reviewExpiresAt = new Date(now.getTime() + 90 * DAY);
        await transaction.duplicateReviewCase.create({
          data: {
            id: reviewCaseId,
            applicationId,
            status: ReviewCaseStatus.OPEN,
            riskScore: assessment.score,
            riskFamilies: assessment.families,
            expiresAt: reviewExpiresAt,
          },
        });
        for (const match of assessment.matches) {
          await transaction.reviewMatch.create({
            data: {
              caseId: reviewCaseId,
              ...(createdSignals[match.signalIndex]
                ? { riskSignalId: createdSignals[match.signalIndex]!.id }
                : {}),
              matchedUserId: match.matchedUserId,
              type: match.type,
              family: match.family,
              confidence: match.confidence,
              summary: match.summary,
              observedFrom: match.observedFrom,
              observedTo: match.observedTo,
            },
          });
        }
        await appendAccountReviewEvent(transaction, {
          caseId: reviewCaseId,
          revision: 1,
          event: "CASE_OPENED",
          payload: {
            riskScore: assessment.score,
            riskFamilies: assessment.families,
            priority: assessment.reviewRequired ? "HIGH" : "LOW",
          },
        });
      }
      await writeAudit(
        {
          event: "REGISTRATION_APPLICATION_CREATED",
          outcome: "SUCCESS",
          ip,
          metadata: {
            applicationId,
            riskPolicyVersion: ACCOUNT_RISK_POLICY_VERSION,
            riskBand:
              assessment.score >= 70
                ? "high"
                : assessment.score >= 40
                  ? "monitor"
                  : "normal",
          },
        },
        transaction,
      );
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return genericRegistrationResult(email);
    }
    throw error;
  }

  if (verificationToken) {
    await sendApplicationVerification(
      applicationId,
      email,
      verificationToken,
      ip,
    );
    return genericRegistrationResult(email);
  }
  const result = await activateVerifiedRegistration(applicationId, ip);
  return result;
}

async function activateVerifiedRegistration(
  applicationId: string,
  ip: string,
): Promise<RegistrationResultDto> {
  const database = getDatabase();
  const now = new Date();
  return database.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${applicationId}))::text AS "lock"`;
    const application = await transaction.registrationApplication.findUnique({
      where: { id: applicationId },
      include: { reviewCase: true },
    });
    if (!application || !application.passwordHash) {
      throw new HttpProblem(
        400,
        "Registration unavailable",
        "This registration can no longer be activated.",
      );
    }
    if (application.status === RegistrationApplicationStatus.ACTIVE) {
      const profile = application.activatedUserId
        ? await transaction.pilotProfile.findUnique({
            where: { userId: application.activatedUserId },
          })
        : null;
      return {
        accepted: true,
        email: application.email,
        status: "active" as const,
        verificationRequired: false,
        ...(profile ? { pilotId: formatPilotId(profile.pilotNumber) } : {}),
        message: "Your AVL Network account is active and ready to sign in.",
      };
    }
    if (
      evaluateAccountRiskDecision(
        application.riskScore,
        application.riskFamilies,
      ).reviewRequired
    ) {
      await transaction.registrationApplication.update({
        where: { id: application.id },
        data: {
          status: RegistrationApplicationStatus.REVIEW_REQUIRED,
          emailVerifiedAt: application.emailVerifiedAt ?? now,
          expiresAt: new Date(now.getTime() + 90 * DAY),
        },
      });
      if (application.reviewCase) {
        await appendAccountReviewEvent(transaction, {
          caseId: application.reviewCase.id,
          revision: application.reviewCase.revision,
          event: "APPLICATION_HELD_FOR_REVIEW",
          payload: { riskBand: "high" },
        });
      }
      return {
        accepted: true,
        email: application.email,
        status: "review_required" as const,
        verificationRequired: false,
        message:
          "Your email is verified. Registration is awaiting a privacy-preserving account review.",
      };
    }

    const existing = await transaction.user.findUnique({
      where: { email: application.email },
      select: { id: true },
    });
    if (existing) {
      await transaction.registrationApplication.update({
        where: { id: application.id },
        data: {
          status: RegistrationApplicationStatus.REJECTED,
          passwordHash: null,
          resolvedAt: now,
        },
      });
      return {
        accepted: true,
        email: application.email,
        status: "active" as const,
        verificationRequired: false,
        message: "The email verification step is complete.",
      };
    }
    const user = await transaction.user.create({
      data: {
        email: application.email,
        passwordHash: application.passwordHash,
        status: AccountStatus.ACTIVE,
        emailVerifiedAt: application.emailVerifiedAt ?? now,
        rulesAcceptedAt: application.rulesAcceptedAt,
        profile: {
          create: {
            realName: application.realName,
            displayName: application.displayName,
            countryCode: application.countryCode,
            preferredSimulator: application.preferredSimulator,
          },
        },
      },
      include: { profile: true },
    });
    await transaction.registrationApplication.update({
      where: { id: application.id },
      data: {
        status: RegistrationApplicationStatus.ACTIVE,
        passwordHash: null,
        emailVerifiedAt: application.emailVerifiedAt ?? now,
        activatedUserId: user.id,
        resolvedAt: now,
      },
    });
    await transaction.registrationVerificationToken.deleteMany({
      where: { applicationId: application.id },
    });
    await transaction.riskSignal.updateMany({
      where: { applicationId: application.id },
      data: { userId: user.id },
    });
    await writeAudit(
      {
        event: "REGISTRATION_ACTIVATED",
        outcome: "SUCCESS",
        userId: user.id,
        ip,
        metadata: { applicationId: application.id },
      },
      transaction,
    );
    if (application.reviewCase) {
      await appendAccountReviewEvent(transaction, {
        caseId: application.reviewCase.id,
        revision: application.reviewCase.revision,
        event: "APPLICATION_ACTIVATED_WITH_MONITORING",
        payload: { riskBand: "monitor" },
      });
    }
    return {
      accepted: true,
      email: application.email,
      status: "active" as const,
      pilotId: formatPilotId(user.profile!.pilotNumber),
      verificationRequired: false,
      message: "Your AVL Network account is active and ready to sign in.",
    };
  });
}

export async function verifyRegistrationEmail(
  token: string,
  ip: string,
): Promise<RegistrationResultDto | null> {
  await enforceRateLimit("verify:ip", ip, 10, 15 * 60 * 1_000);
  const database = getDatabase();
  const now = new Date();
  const record = await database.$transaction(async (transaction) => {
    const candidate =
      await transaction.registrationVerificationToken.findUnique({
        where: { tokenHash: hashSecret(token) },
        include: { application: true },
      });
    if (!candidate) return null;
    const consumed = await transaction.registrationVerificationToken.updateMany(
      {
        where: { id: candidate.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      },
    );
    if (consumed.count !== 1 || candidate.application.expiresAt <= now) {
      throw new HttpProblem(
        400,
        "Verification link invalid",
        "This verification link is invalid or has expired.",
      );
    }
    await transaction.registrationApplication.update({
      where: { id: candidate.applicationId },
      data: { emailVerifiedAt: now },
    });
    return candidate.applicationId;
  });
  if (!record) {
    return null;
  }
  return activateVerifiedRegistration(record, ip);
}

export async function resendRegistrationVerification(
  emailInput: string,
  ip: string,
): Promise<boolean> {
  const email = normalizeEmail(emailInput);
  const application = await getDatabase().registrationApplication.findUnique({
    where: { email },
  });
  if (
    !application ||
    application.status !== RegistrationApplicationStatus.PENDING_VERIFICATION ||
    application.emailVerifiedAt ||
    application.expiresAt <= new Date()
  ) {
    return false;
  }
  const token = createOpaqueToken();
  const now = new Date();
  await getDatabase().$transaction([
    getDatabase().registrationVerificationToken.updateMany({
      where: { applicationId: application.id, consumedAt: null },
      data: { consumedAt: now },
    }),
    getDatabase().registrationVerificationToken.create({
      data: {
        applicationId: application.id,
        tokenHash: hashSecret(token),
        expiresAt: new Date(now.getTime() + DAY),
      },
    }),
  ]);
  await sendApplicationVerification(application.id, email, token, ip);
  return true;
}

export async function expireRegistrationApplications(now = new Date()) {
  return getDatabase().$transaction(async (transaction) => {
    const expired = await transaction.registrationApplication.findMany({
      where: {
        expiresAt: { lte: now },
        status: {
          in: [
            RegistrationApplicationStatus.PENDING_VERIFICATION,
            RegistrationApplicationStatus.REVIEW_REQUIRED,
          ],
        },
      },
      select: {
        id: true,
        reviewCase: { select: { id: true, revision: true } },
      },
    });
    for (const application of expired) {
      await transaction.registrationApplication.update({
        where: { id: application.id },
        data: {
          status: RegistrationApplicationStatus.EXPIRED,
          passwordHash: null,
          resolvedAt: now,
        },
      });
      if (application.reviewCase) {
        await transaction.duplicateReviewCase.update({
          where: { id: application.reviewCase.id },
          data: { status: ReviewCaseStatus.EXPIRED, closedAt: now },
        });
        await appendAccountReviewEvent(transaction, {
          caseId: application.reviewCase.id,
          revision: application.reviewCase.revision,
          event: "CASE_EXPIRED",
        });
      }
    }
    return expired.length;
  });
}

export async function expireOpenReviewCases(now = new Date()) {
  return getDatabase().$transaction(async (transaction) => {
    const expired = await transaction.duplicateReviewCase.findMany({
      where: { status: ReviewCaseStatus.OPEN, expiresAt: { lte: now } },
      include: { application: true },
    });
    for (const reviewCase of expired) {
      await transaction.duplicateReviewCase.update({
        where: { id: reviewCase.id },
        data: { status: ReviewCaseStatus.EXPIRED, closedAt: now },
      });
      if (
        reviewCase.application.status ===
        RegistrationApplicationStatus.REVIEW_REQUIRED
      ) {
        await transaction.registrationVerificationToken.deleteMany({
          where: { applicationId: reviewCase.applicationId },
        });
        await transaction.registrationApplication.update({
          where: { id: reviewCase.applicationId },
          data: {
            status: RegistrationApplicationStatus.EXPIRED,
            passwordHash: null,
            resolvedAt: now,
          },
        });
      }
      await transaction.riskSignal.updateMany({
        where: { applicationId: reviewCase.applicationId },
        data: { reviewHold: false },
      });
      await appendAccountReviewEvent(transaction, {
        caseId: reviewCase.id,
        revision: reviewCase.revision,
        event: "CASE_EXPIRED",
      });
    }
    return expired.length;
  });
}
