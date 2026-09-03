// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AccountStatus,
  RegistrationApplicationStatus,
  ReviewCaseStatus,
  ReviewDecision,
  RiskSignalFamily,
  RiskSignalType,
  Simulator,
  UserRole,
} from "@/generated/prisma/client";

vi.mock("./admin-passkeys", () => ({
  beginBoundAdminAssertion: vi.fn(async () => ({
    flowId: randomUUID(),
    options: { challenge: "test" },
  })),
  verifyBoundAdminAssertion: vi.fn(
    async (
      auth: { user: { id: string } },
      _purpose: string,
      flowId: string,
    ) => ({
      credentialId: `cred-${auth.user.id}`,
      challengeDigest: Buffer.from(`${auth.user.id}:${flowId}`)
        .toString("hex")
        .slice(0, 64)
        .padEnd(64, "0"),
    }),
  ),
}));

const realtime = vi.hoisted(() => ({
  activeSessionForUser: vi.fn(async () => "network-session-id"),
  endNetworkSession: vi.fn(async () => ({ id: "network-session-id" })),
}));
vi.mock("@/realtime/network-state", () => realtime);

import { approveReviewDecision, beginReviewApproval } from "./account-reviews";
import type { AuthenticatedRequest } from "./auth";
import { getDatabase } from "./db";
import { hashPassword } from "./security";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const testTargetIsSafe = Boolean(
  testDatabaseUrl && /(?:test|schema=review_test)/i.test(testDatabaseUrl),
);

process.env.DATABASE_URL =
  testDatabaseUrl ?? "postgresql://test:test@localhost:5432/avl_review_test";
process.env.AUTH_ACCESS_TOKEN_SECRET ??=
  "review-access-secret-with-at-least-32-characters";
process.env.AUTH_TOKEN_HASH_SECRET ??=
  "review-token-hash-secret-with-32-characters";
process.env.NETWORK_TICKET_HASH_SECRET ??=
  "review-network-secret-with-at-least-32-characters";
process.env.ACCOUNT_REVIEW_EVENT_HMAC_SECRET ??=
  "review-event-secret-with-at-least-32-characters";
process.env.ACCOUNT_RISK_HMAC_KEYS ??=
  "vtest:review-risk-secret-with-at-least-32-characters";

describe.skipIf(!testTargetIsSafe)("two-person account review", () => {
  const database = getDatabase();

  beforeEach(async () => {
    realtime.activeSessionForUser.mockClear();
    realtime.endNetworkSession.mockClear();
    await database.$executeRawUnsafe(
      'TRUNCATE TABLE "BreakGlassActivation", "AccountReviewEvent", "ReviewApproval", "ReviewRecommendation", "ReviewMatch", "DuplicateReviewCase", "RiskSignal", "RegistrationVerificationToken", "RegistrationApplication", "User" RESTART IDENTITY CASCADE',
    );
  });

  afterAll(async () => database.$disconnect());

  async function createAdmin(role: UserRole, suffix: string) {
    const user = await database.user.create({
      data: {
        email: `admin-${suffix}@review-test.invalid`,
        passwordHash: "not-used-in-this-test",
        status: AccountStatus.ACTIVE,
        emailVerifiedAt: new Date(),
        rulesAcceptedAt: new Date(),
        role,
        profile: {
          create: {
            realName: `Admin ${suffix}`,
            displayName: `Admin ${suffix}`,
            countryCode: "TR",
            preferredSimulator: Simulator.MSFS_2024,
          },
        },
      },
    });
    await database.adminWebAuthnCredential.create({
      data: {
        id: `cred-${user.id}`,
        userId: user.id,
        publicKey: Buffer.from([1, 2, 3]),
        transports: ["usb"],
        deviceType: "singleDevice",
        label: "Test passkey",
      },
    });
    const session = await database.session.create({
      data: {
        userId: user.id,
        clientType: "WEB",
        refreshTokenHash: suffix.repeat(64).slice(0, 64),
        expiresAt: new Date(Date.now() + 60_000),
      },
      include: { user: { include: { profile: true } } },
    });
    return {
      session,
      user: session.user,
      source: "cookie" as const,
    } satisfies AuthenticatedRequest;
  }

  async function createReviewFixture(recommenderId: string) {
    const oldUser = await database.user.create({
      data: {
        email: "old-pilot@review-test.invalid",
        passwordHash: "old-password-hash",
        status: AccountStatus.ACTIVE,
        emailVerifiedAt: new Date(),
        rulesAcceptedAt: new Date(),
        profile: {
          create: {
            realName: "Original Pilot",
            displayName: "Original",
            countryCode: "TR",
            preferredSimulator: Simulator.MSFS_2024,
          },
        },
      },
      include: { profile: true },
    });
    const oldSession = await database.session.create({
      data: {
        userId: oldUser.id,
        clientType: "AVLPILOT",
        refreshTokenHash: "f".repeat(64),
        expiresAt: new Date(Date.now() + 60_000),
        refreshTokens: {
          create: { tokenHash: "e".repeat(64) },
        },
      },
    });
    const application = await database.registrationApplication.create({
      data: {
        email: "replacement@review-test.invalid",
        passwordHash: await hashPassword("Flightdeck2026!"),
        realName: "Replacement Pilot",
        displayName: "Replacement",
        countryCode: "TR",
        preferredSimulator: Simulator.MSFS_2024,
        rulesAcceptedAt: new Date(),
        status: RegistrationApplicationStatus.REVIEW_REQUIRED,
        emailVerifiedAt: new Date(),
        riskScore: 80,
        riskPolicyVersion: "test-v1",
        riskFamilies: [RiskSignalFamily.IDENTITY, RiskSignalFamily.DEVICE],
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const reviewCase = await database.duplicateReviewCase.create({
      data: {
        applicationId: application.id,
        status: ReviewCaseStatus.OPEN,
        riskScore: 80,
        riskFamilies: [RiskSignalFamily.IDENTITY, RiskSignalFamily.DEVICE],
        targetUserId: oldUser.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await database.reviewMatch.create({
      data: {
        caseId: reviewCase.id,
        matchedUserId: oldUser.id,
        type: RiskSignalType.WEB_DEVICE_KEY,
        family: RiskSignalFamily.DEVICE,
        confidence: 95,
        summary: "Test evidence",
        observedFrom: new Date(),
        observedTo: new Date(),
      },
    });
    await database.reviewRecommendation.create({
      data: {
        caseId: reviewCase.id,
        revision: 1,
        decision: ReviewDecision.REPLACE_EXISTING_ACCOUNT,
        targetUserId: oldUser.id,
        reason: "Verified duplicate evidence for integration testing.",
        createdById: recommenderId,
      },
    });
    return { application, oldSession, oldUser, reviewCase };
  }

  it("atomically applies a replacement only after two distinct approvals", async () => {
    const firstAdmin = await createAdmin(UserRole.USER_ADMIN, "a");
    const secondAdmin = await createAdmin(UserRole.SUPER_ADMIN, "b");
    const fixture = await createReviewFixture(firstAdmin.user.id);
    const input = {
      revision: 1,
      decision: "replaceExistingAccount" as const,
      targetUserId: fixture.oldUser.id,
      flowId: randomUUID(),
      response: {},
    };
    const first = await approveReviewDecision(
      firstAdmin,
      fixture.reviewCase.id,
      input,
    );
    expect(first).toMatchObject({ applied: false, approvalCount: 1 });
    expect(
      await database.user.findUniqueOrThrow({
        where: { id: fixture.oldUser.id },
      }),
    ).toMatchObject({ status: AccountStatus.ACTIVE });

    const second = await approveReviewDecision(
      secondAdmin,
      fixture.reviewCase.id,
      { ...input, flowId: randomUUID() },
    );
    expect(second).toMatchObject({ applied: true, approvalCount: 2 });
    expect(
      await database.user.findUniqueOrThrow({
        where: { id: fixture.oldUser.id },
      }),
    ).toMatchObject({ status: AccountStatus.DISABLED });
    expect(
      await database.session.findUniqueOrThrow({
        where: { id: fixture.oldSession.id },
      }),
    ).toMatchObject({ revokedAt: expect.any(Date) });
    expect(
      await database.sessionRefreshToken.findFirstOrThrow({
        where: { sessionId: fixture.oldSession.id },
      }),
    ).toMatchObject({ status: "REVOKED" });
    const activated = await database.registrationApplication.findUniqueOrThrow({
      where: { id: fixture.application.id },
      include: { activatedUser: { include: { profile: true } } },
    });
    expect(activated).toMatchObject({
      status: RegistrationApplicationStatus.ACTIVE,
      passwordHash: null,
      activatedUser: { status: AccountStatus.ACTIVE },
    });
    expect(activated.activatedUser?.profile?.pilotNumber).not.toBe(
      fixture.oldUser.profile?.pilotNumber,
    );
    expect(
      await database.duplicateReviewCase.findUniqueOrThrow({
        where: { id: fixture.reviewCase.id },
      }),
    ).toMatchObject({
      status: ReviewCaseStatus.RESOLVED,
      resolution: ReviewDecision.REPLACE_EXISTING_ACCOUNT,
    });
    expect(realtime.endNetworkSession).toHaveBeenCalledOnce();
  });

  it("rejects Support Agent approval and repeated approval by one admin", async () => {
    const firstAdmin = await createAdmin(UserRole.USER_ADMIN, "c");
    await createAdmin(UserRole.SUPER_ADMIN, "d");
    const support = await createAdmin(UserRole.SUPPORT_AGENT, "s");
    const fixture = await createReviewFixture(firstAdmin.user.id);
    const challengeInput = {
      revision: 1,
      decision: "replaceExistingAccount" as const,
      targetUserId: fixture.oldUser.id,
    };
    await expect(
      beginReviewApproval(support, fixture.reviewCase.id, challengeInput),
    ).rejects.toMatchObject({ status: 403 });
    const approval = {
      ...challengeInput,
      flowId: randomUUID(),
      response: {},
    };
    await approveReviewDecision(firstAdmin, fixture.reviewCase.id, approval);
    await expect(
      approveReviewDecision(firstAdmin, fixture.reviewCase.id, {
        ...approval,
        flowId: randomUUID(),
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
