import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  AccountStatus,
  BreakGlassStatus,
  Prisma,
  RefreshTokenStatus,
  RegistrationApplicationStatus,
  ReviewCaseStatus,
  ReviewDecision,
  UserRole,
} from "@/generated/prisma/client";
import {
  activeSessionForUser,
  endNetworkSession,
} from "@/realtime/network-state";

import { appendAccountReviewEvent } from "./account-review-audit";
import {
  beginBoundAdminAssertion,
  verifyBoundAdminAssertion,
} from "./admin-passkeys";
import type { AuthenticatedRequest } from "./auth";
import { writeAudit } from "./audit";
import { getDatabase } from "./db";
import { getServerEnvironment } from "./env";
import { HttpProblem } from "./http";
import { publishSecurityAlert } from "./security-alerts";

const reviewDecisionSchema = z.enum([
  "clearAndActivate",
  "replaceExistingAccount",
  "rejectApplication",
]);

export const reviewRecommendationSchema = z.object({
  decision: reviewDecisionSchema,
  targetUserId: z.string().trim().min(1).max(32).nullable(),
  reason: z.string().trim().min(20).max(1000),
});

export const reviewApprovalChallengeSchema = z.object({
  revision: z.number().int().min(1),
  decision: reviewDecisionSchema,
  targetUserId: z.string().trim().min(1).max(32).nullable(),
});

export const reviewApprovalSchema = reviewApprovalChallengeSchema.extend({
  flowId: z.string().uuid(),
  response: z.unknown(),
});

export const breakGlassApprovalSchema = reviewApprovalSchema;
export const breakGlassConfirmationChallengeSchema = z.object({
  activationId: z.string().uuid(),
});
export const breakGlassConfirmationSchema =
  breakGlassConfirmationChallengeSchema.extend({
    flowId: z.string().uuid(),
    response: z.unknown(),
  });

const databaseDecision = {
  clearAndActivate: ReviewDecision.CLEAR_AND_ACTIVATE,
  replaceExistingAccount: ReviewDecision.REPLACE_EXISTING_ACCOUNT,
  rejectApplication: ReviewDecision.REJECT_APPLICATION,
} as const;

function canApprove(role: UserRole) {
  return role === UserRole.USER_ADMIN || role === UserRole.SUPER_ADMIN;
}

function ensureDecisionTarget(
  decision: ReviewDecision,
  targetUserId: string | null,
) {
  if (decision === ReviewDecision.REPLACE_EXISTING_ACCOUNT && !targetUserId)
    throw new HttpProblem(
      422,
      "Target account required",
      "Select the existing duplicate account for this decision.",
    );
  if (decision !== ReviewDecision.REPLACE_EXISTING_ACCOUNT && targetUserId)
    throw new HttpProblem(
      422,
      "Unexpected target account",
      "This decision must not include an existing account target.",
    );
}

export async function listDuplicateReviewCases() {
  return getDatabase().duplicateReviewCase.findMany({
    where: { status: ReviewCaseStatus.OPEN },
    select: {
      id: true,
      revision: true,
      riskScore: true,
      riskFamilies: true,
      openedAt: true,
      expiresAt: true,
      application: {
        select: {
          email: true,
          displayName: true,
          countryCode: true,
          status: true,
          emailVerifiedAt: true,
          createdAt: true,
        },
      },
      matches: {
        select: {
          id: true,
          type: true,
          family: true,
          confidence: true,
          summary: true,
          observedFrom: true,
          observedTo: true,
          matchedUser: {
            select: {
              id: true,
              status: true,
              profile: { select: { pilotNumber: true, displayName: true } },
            },
          },
        },
      },
      recommendations: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          revision: true,
          decision: true,
          targetUserId: true,
          reason: true,
          createdAt: true,
          createdBy: {
            select: { profile: { select: { displayName: true } } },
          },
        },
      },
      approvals: {
        select: {
          revision: true,
          decision: true,
          targetUserId: true,
          createdAt: true,
          approvedBy: {
            select: { profile: { select: { displayName: true } } },
          },
        },
      },
    },
    orderBy: [{ riskScore: "desc" }, { openedAt: "asc" }],
    take: 200,
  });
}

export async function recommendDuplicateReviewDecision(
  auth: AuthenticatedRequest,
  caseId: string,
  input: z.infer<typeof reviewRecommendationSchema>,
) {
  const decision = databaseDecision[input.decision];
  ensureDecisionTarget(decision, input.targetUserId);
  return getDatabase().$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT id FROM "DuplicateReviewCase" WHERE id = ${caseId}::uuid FOR UPDATE`;
    const reviewCase = await transaction.duplicateReviewCase.findUnique({
      where: { id: caseId },
      include: { application: true, matches: true },
    });
    if (!reviewCase || reviewCase.status !== ReviewCaseStatus.OPEN)
      throw new HttpProblem(
        404,
        "Review unavailable",
        "The review case is no longer open.",
      );
    if (
      input.targetUserId &&
      !reviewCase.matches.some(
        (match) => match.matchedUserId === input.targetUserId,
      )
    ) {
      throw new HttpProblem(
        422,
        "Target account rejected",
        "The selected account is not an evidence-linked review match.",
      );
    }
    const revision = reviewCase.revision + 1;
    const recommendation = await transaction.reviewRecommendation.create({
      data: {
        caseId,
        revision,
        decision,
        targetUserId: input.targetUserId,
        reason: input.reason,
        createdById: auth.user.id,
      },
    });
    await transaction.duplicateReviewCase.update({
      where: { id: caseId },
      data: { revision, targetUserId: input.targetUserId },
    });
    await appendAccountReviewEvent(transaction, {
      caseId,
      revision,
      actorUserId: auth.user.id,
      event: "RECOMMENDATION_RECORDED",
      payload: {
        decision,
        targetUserId: input.targetUserId,
        reason: input.reason,
      },
    });
    return recommendation;
  });
}

async function ensureApprovalReadiness(
  auth: AuthenticatedRequest,
  caseId: string,
) {
  if (!canApprove(auth.user.role))
    throw new HttpProblem(
      403,
      "Approval denied",
      "Only a User Admin or Super Admin may approve account review decisions.",
    );
  const eligibleCredentials =
    await getDatabase().adminWebAuthnCredential.findMany({
      where: {
        user: {
          status: AccountStatus.ACTIVE,
          role: { in: [UserRole.USER_ADMIN, UserRole.SUPER_ADMIN] },
        },
      },
      distinct: ["userId"],
      select: { userId: true },
    });
  if (eligibleCredentials.length < 2)
    throw new HttpProblem(
      503,
      "Review approvals not enabled",
      "Two different eligible administrators must enroll passkeys first.",
      undefined,
      undefined,
      { code: "review_approvals_not_ready" },
    );
  const reviewCase = await getDatabase().duplicateReviewCase.findUnique({
    where: { id: caseId },
    include: { application: true },
  });
  if (!reviewCase || reviewCase.status !== ReviewCaseStatus.OPEN)
    throw new HttpProblem(
      404,
      "Review unavailable",
      "The review case is no longer open.",
    );
  if (
    reviewCase.targetUserId === auth.user.id ||
    reviewCase.application.email === auth.user.email
  ) {
    throw new HttpProblem(
      409,
      "Self-approval rejected",
      "You cannot approve your own review case.",
    );
  }
  return reviewCase;
}

export async function beginReviewApproval(
  auth: AuthenticatedRequest,
  caseId: string,
  input: z.infer<typeof reviewApprovalChallengeSchema>,
) {
  const reviewCase = await ensureApprovalReadiness(auth, caseId);
  const decision = databaseDecision[input.decision];
  ensureDecisionTarget(decision, input.targetUserId);
  if (reviewCase.revision !== input.revision)
    throw new HttpProblem(
      409,
      "Review changed",
      "Reload the case before approving it.",
    );
  const recommendation = await getDatabase().reviewRecommendation.findFirst({
    where: {
      caseId,
      revision: input.revision,
      decision,
      targetUserId: input.targetUserId,
    },
  });
  if (!recommendation)
    throw new HttpProblem(
      409,
      "Recommendation required",
      "Approve only the current recorded recommendation.",
    );
  const binding = {
    caseId,
    revision: input.revision,
    decision,
    targetUserId: input.targetUserId,
  };
  return beginBoundAdminAssertion(auth, "review-approval", binding);
}

async function activateApplication(
  transaction: Prisma.TransactionClient,
  application: Prisma.RegistrationApplicationGetPayload<object>,
) {
  if (!application.passwordHash)
    throw new HttpProblem(
      409,
      "Application credentials unavailable",
      "The application cannot be activated.",
    );
  const existing = await transaction.user.findUnique({
    where: { email: application.email },
    select: { id: true },
  });
  if (existing)
    throw new HttpProblem(
      409,
      "Email already active",
      "The application email is already active.",
    );
  return transaction.user.create({
    data: {
      email: application.email,
      passwordHash: application.passwordHash,
      status: AccountStatus.ACTIVE,
      emailVerifiedAt: application.emailVerifiedAt ?? new Date(),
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
}

async function applyApprovedDecision(
  transaction: Prisma.TransactionClient,
  reviewCase: Prisma.DuplicateReviewCaseGetPayload<{
    include: { application: true };
  }>,
  decision: ReviewDecision,
  targetUserId: string | null,
  actorUserId: string,
) {
  const now = new Date();
  const application = reviewCase.application;
  if (
    application.status === RegistrationApplicationStatus.ACTIVE &&
    decision !== ReviewDecision.CLEAR_AND_ACTIVATE
  ) {
    throw new HttpProblem(
      409,
      "Existing account protected",
      "Monitoring reviews cannot automatically punish an already active account.",
    );
  }
  let activatedUserId = application.activatedUserId;
  if (decision === ReviewDecision.REPLACE_EXISTING_ACCOUNT) {
    const target = await transaction.user.findUnique({
      where: { id: targetUserId! },
    });
    if (!target || target.role !== UserRole.PILOT)
      throw new HttpProblem(
        409,
        "Target account protected",
        "Administrative accounts require a separate security process.",
      );
    const sessions = await transaction.session.findMany({
      where: { userId: target.id, revokedAt: null },
      select: { id: true },
    });
    const sessionIds = sessions.map((session) => session.id);
    await transaction.session.updateMany({
      where: { id: { in: sessionIds } },
      data: { revokedAt: now, revokeReason: "duplicate-review" },
    });
    await transaction.sessionRefreshToken.updateMany({
      where: {
        sessionId: { in: sessionIds },
        status: RefreshTokenStatus.CURRENT,
      },
      data: { status: RefreshTokenStatus.REVOKED },
    });
    await transaction.user.update({
      where: { id: target.id },
      data: { status: AccountStatus.DISABLED },
    });
  }
  if (
    (decision === ReviewDecision.CLEAR_AND_ACTIVATE ||
      decision === ReviewDecision.REPLACE_EXISTING_ACCOUNT) &&
    application.status === RegistrationApplicationStatus.REVIEW_REQUIRED
  ) {
    const activated = await activateApplication(transaction, application);
    activatedUserId = activated.id;
    await transaction.registrationApplication.update({
      where: { id: application.id },
      data: {
        status: RegistrationApplicationStatus.ACTIVE,
        passwordHash: null,
        activatedUserId: activated.id,
        resolvedAt: now,
      },
    });
    await transaction.registrationVerificationToken.deleteMany({
      where: { applicationId: application.id },
    });
    await transaction.riskSignal.updateMany({
      where: { applicationId: application.id },
      data: { userId: activated.id, reviewHold: false },
    });
  } else if (decision === ReviewDecision.REJECT_APPLICATION) {
    await transaction.registrationVerificationToken.deleteMany({
      where: { applicationId: application.id },
    });
    await transaction.registrationApplication.update({
      where: { id: application.id },
      data: {
        status: RegistrationApplicationStatus.REJECTED,
        passwordHash: null,
        resolvedAt: now,
      },
    });
    await transaction.riskSignal.updateMany({
      where: { applicationId: application.id },
      data: { reviewHold: false },
    });
  } else {
    await transaction.riskSignal.updateMany({
      where: { applicationId: application.id },
      data: { reviewHold: false },
    });
  }
  await transaction.duplicateReviewCase.update({
    where: { id: reviewCase.id },
    data: {
      status: ReviewCaseStatus.RESOLVED,
      resolution: decision,
      targetUserId,
      closedAt: now,
    },
  });
  await appendAccountReviewEvent(transaction, {
    caseId: reviewCase.id,
    revision: reviewCase.revision,
    actorUserId,
    event: "DECISION_APPLIED",
    payload: { decision, targetUserId, activatedUserId },
  });
}

async function removeRealtimeSessionAfterCommit(targetUserId: string | null) {
  if (!targetUserId) return;
  const networkSessionId = await activeSessionForUser(targetUserId).catch(
    () => null,
  );
  if (networkSessionId)
    await endNetworkSession(networkSessionId, "duplicate-review").catch(
      () => undefined,
    );
}

export async function approveReviewDecision(
  auth: AuthenticatedRequest,
  caseId: string,
  input: z.infer<typeof reviewApprovalSchema>,
) {
  await ensureApprovalReadiness(auth, caseId);
  const decision = databaseDecision[input.decision];
  ensureDecisionTarget(decision, input.targetUserId);
  const binding = {
    caseId,
    revision: input.revision,
    decision,
    targetUserId: input.targetUserId,
  };
  const proof = await verifyBoundAdminAssertion(
    auth,
    "review-approval",
    input.flowId,
    binding,
    input.response,
  );
  const result = await getDatabase().$transaction(
    async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM "DuplicateReviewCase" WHERE id = ${caseId}::uuid FOR UPDATE`;
      const reviewCase = await transaction.duplicateReviewCase.findUnique({
        where: { id: caseId },
        include: { application: true },
      });
      if (!reviewCase || reviewCase.status !== ReviewCaseStatus.OPEN)
        throw new HttpProblem(
          409,
          "Review changed",
          "The review case is no longer open.",
        );
      if (reviewCase.revision !== input.revision)
        throw new HttpProblem(
          409,
          "Review changed",
          "Reload the case before approving it.",
        );
      const priorApproval = await transaction.reviewApproval.findUnique({
        where: {
          caseId_revision_approvedById: {
            caseId,
            revision: input.revision,
            approvedById: auth.user.id,
          },
        },
        select: { id: true },
      });
      if (priorApproval)
        throw new HttpProblem(
          409,
          "Approval already recorded",
          "A different eligible administrator must provide the next approval.",
        );
      const approval = await transaction.reviewApproval.create({
        data: {
          id: randomUUID(),
          caseId,
          revision: input.revision,
          decision,
          targetUserId: input.targetUserId,
          approvedById: auth.user.id,
          credentialId: proof.credentialId,
          challengeDigest: proof.challengeDigest,
        },
      });
      await appendAccountReviewEvent(transaction, {
        caseId,
        revision: input.revision,
        actorUserId: auth.user.id,
        event: "APPROVAL_RECORDED",
        payload: { decision, targetUserId: input.targetUserId },
      });
      const approvals = await transaction.reviewApproval.findMany({
        where: {
          caseId,
          revision: input.revision,
          decision,
          targetUserId: input.targetUserId,
        },
        distinct: ["approvedById"],
      });
      if (approvals.length >= 2) {
        await applyApprovedDecision(
          transaction,
          reviewCase,
          decision,
          input.targetUserId,
          auth.user.id,
        );
      }
      return {
        approval,
        applied: approvals.length >= 2,
        approvalCount: approvals.length,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
  if (
    result.applied &&
    decision === ReviewDecision.REPLACE_EXISTING_ACCOUNT &&
    input.targetUserId
  ) {
    // Database revocation is the authoritative atomic security boundary. The
    // realtime authorization timer also observes it; this is a best-effort
    // immediate cleanup after commit so no external Redis side effect can
    // escape a rolled-back database transaction.
    await removeRealtimeSessionAfterCommit(input.targetUserId);
  }
  await writeAudit({
    event: result.applied
      ? "ACCOUNT_REVIEW_DECISION_APPLIED"
      : "ACCOUNT_REVIEW_APPROVED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    metadata: {
      caseId,
      revision: input.revision,
      decision,
      applied: result.applied,
    },
  });
  return result;
}

async function breakGlassPhysicalCredentialIds(auth: AuthenticatedRequest) {
  const environment = getServerEnvironment();
  if (
    !environment.breakGlassEnabled ||
    !environment.breakGlassAdminUserId ||
    auth.user.id !== environment.breakGlassAdminUserId ||
    auth.user.role !== UserRole.SUPER_ADMIN
  )
    throw new HttpProblem(
      404,
      "Protected operation unavailable",
      "Break-glass review is not enabled for this administrator.",
    );
  const credentials = await getDatabase().adminWebAuthnCredential.findMany({
    where: {
      userId: auth.user.id,
      transports: { hasSome: ["usb", "nfc"] },
    },
    select: { id: true },
  });
  if (!credentials.length)
    throw new HttpProblem(
      428,
      "Physical passkey required",
      "The offline Super Admin must use an enrolled USB or NFC passkey.",
    );
  return credentials.map((credential) => credential.id);
}

export async function beginBreakGlassApproval(
  auth: AuthenticatedRequest,
  caseId: string,
  input: z.infer<typeof reviewApprovalChallengeSchema>,
) {
  const credentialIds = await breakGlassPhysicalCredentialIds(auth);
  const reviewCase = await getDatabase().duplicateReviewCase.findUnique({
    where: { id: caseId },
  });
  const decision = databaseDecision[input.decision];
  ensureDecisionTarget(decision, input.targetUserId);
  if (
    !reviewCase ||
    reviewCase.status !== ReviewCaseStatus.OPEN ||
    reviewCase.revision !== input.revision
  )
    throw new HttpProblem(409, "Review changed", "Reload the review case.");
  const recommendation = await getDatabase().reviewRecommendation.findFirst({
    where: {
      caseId,
      revision: input.revision,
      decision,
      targetUserId: input.targetUserId,
    },
  });
  if (!recommendation)
    throw new HttpProblem(
      409,
      "Recommendation required",
      "Break-glass cannot bypass a recorded investigation recommendation.",
    );
  const binding = {
    caseId,
    revision: input.revision,
    decision,
    targetUserId: input.targetUserId,
    breakGlass: true,
  };
  return beginBoundAdminAssertion(
    auth,
    "break-glass-approval",
    binding,
    credentialIds,
  );
}

export async function applyBreakGlassApproval(
  auth: AuthenticatedRequest,
  caseId: string,
  input: z.infer<typeof breakGlassApprovalSchema>,
) {
  const credentialIds = await breakGlassPhysicalCredentialIds(auth);
  const decision = databaseDecision[input.decision];
  ensureDecisionTarget(decision, input.targetUserId);
  const binding = {
    caseId,
    revision: input.revision,
    decision,
    targetUserId: input.targetUserId,
    breakGlass: true,
  };
  const proof = await verifyBoundAdminAssertion(
    auth,
    "break-glass-approval",
    input.flowId,
    binding,
    input.response,
    credentialIds,
  );
  await publishSecurityAlert({
    subject: "AVL Network break-glass activation",
    event: "BREAK_GLASS_ACTIVATION_ATTEMPT",
    metadata: {
      caseId,
      revision: input.revision,
      decision,
      actorUserId: auth.user.id,
    },
  });
  const result = await getDatabase().$transaction(
    async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM "DuplicateReviewCase" WHERE id = ${caseId}::uuid FOR UPDATE`;
      const reviewCase = await transaction.duplicateReviewCase.findUnique({
        where: { id: caseId },
        include: { application: true },
      });
      if (
        !reviewCase ||
        reviewCase.status !== ReviewCaseStatus.OPEN ||
        reviewCase.revision !== input.revision
      )
        throw new HttpProblem(409, "Review changed", "Reload the review case.");
      await applyApprovedDecision(
        transaction,
        reviewCase,
        decision,
        input.targetUserId,
        auth.user.id,
      );
      const activation = await transaction.breakGlassActivation.create({
        data: {
          id: randomUUID(),
          caseId,
          revision: input.revision,
          decision,
          targetUserId: input.targetUserId,
          activatedById: auth.user.id,
          credentialId: proof.credentialId,
          challengeDigest: proof.challengeDigest,
          reviewDueAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
        },
      });
      await appendAccountReviewEvent(transaction, {
        caseId,
        revision: input.revision,
        actorUserId: auth.user.id,
        event: "BREAK_GLASS_ACTIVATED",
        payload: {
          activationId: activation.id,
          decision,
          targetUserId: input.targetUserId,
        },
      });
      return activation;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
  if (decision === ReviewDecision.REPLACE_EXISTING_ACCOUNT)
    await removeRealtimeSessionAfterCommit(input.targetUserId);
  await writeAudit({
    event: "ACCOUNT_REVIEW_BREAK_GLASS_ACTIVATED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    metadata: { caseId, activationId: result.id },
  });
  return { activationId: result.id, reviewDueAt: result.reviewDueAt };
}

function canConfirmBreakGlass(role: UserRole) {
  return role === UserRole.USER_ADMIN || role === UserRole.SUPER_ADMIN;
}

async function requirePendingBreakGlass(
  auth: AuthenticatedRequest,
  activationId: string,
) {
  if (!canConfirmBreakGlass(auth.user.role))
    throw new HttpProblem(
      403,
      "Review denied",
      "An eligible admin is required.",
    );
  const activation = await getDatabase().breakGlassActivation.findUnique({
    where: { id: activationId },
  });
  if (
    !activation ||
    (activation.status !== BreakGlassStatus.PENDING_REVIEW &&
      activation.status !== BreakGlassStatus.OVERDUE)
  )
    throw new HttpProblem(
      404,
      "Review unavailable",
      "The activation is not pending review.",
    );
  if (activation.activatedById === auth.user.id)
    throw new HttpProblem(
      409,
      "Independent review required",
      "A different admin must review this activation.",
    );
  return activation;
}

export async function beginBreakGlassConfirmation(
  auth: AuthenticatedRequest,
  activationId: string,
) {
  const activation = await requirePendingBreakGlass(auth, activationId);
  return beginBoundAdminAssertion(auth, "break-glass-confirmation", {
    activationId: activation.id,
    caseId: activation.caseId,
    activatedById: activation.activatedById,
  });
}

export async function confirmBreakGlassActivation(
  auth: AuthenticatedRequest,
  input: z.infer<typeof breakGlassConfirmationSchema>,
) {
  const activation = await requirePendingBreakGlass(auth, input.activationId);
  const binding = {
    activationId: activation.id,
    caseId: activation.caseId,
    activatedById: activation.activatedById,
  };
  const proof = await verifyBoundAdminAssertion(
    auth,
    "break-glass-confirmation",
    input.flowId,
    binding,
    input.response,
  );
  const confirmed = await getDatabase().$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT id FROM "BreakGlassActivation" WHERE id = ${activation.id}::uuid FOR UPDATE`;
    const updated = await transaction.breakGlassActivation.updateMany({
      where: {
        id: activation.id,
        status: {
          in: [BreakGlassStatus.PENDING_REVIEW, BreakGlassStatus.OVERDUE],
        },
        activatedById: { not: auth.user.id },
      },
      data: {
        status: BreakGlassStatus.CONFIRMED,
        reviewedById: auth.user.id,
        reviewedAt: new Date(),
      },
    });
    if (updated.count !== 1)
      throw new HttpProblem(
        409,
        "Review changed",
        "The activation was already reviewed.",
      );
    await appendAccountReviewEvent(transaction, {
      caseId: activation.caseId,
      revision: activation.revision,
      actorUserId: auth.user.id,
      event: "BREAK_GLASS_CONFIRMED",
      payload: {
        activationId: activation.id,
        credentialId: proof.credentialId,
      },
    });
    return activation.id;
  });
  await publishSecurityAlert({
    subject: "AVL Network break-glass review completed",
    event: "BREAK_GLASS_CONFIRMED",
    metadata: {
      activationId: confirmed,
      reviewerUserId: auth.user.id,
    },
  }).catch(() => undefined);
  return { confirmed: true };
}

export async function listPendingBreakGlassActivations() {
  return getDatabase().breakGlassActivation.findMany({
    where: {
      status: {
        in: [BreakGlassStatus.PENDING_REVIEW, BreakGlassStatus.OVERDUE],
      },
    },
    select: {
      id: true,
      caseId: true,
      revision: true,
      decision: true,
      status: true,
      activatedAt: true,
      reviewDueAt: true,
      activatedBy: { select: { profile: { select: { displayName: true } } } },
    },
    orderBy: { reviewDueAt: "asc" },
  });
}
