CREATE TYPE "RegistrationApplicationStatus" AS ENUM (
  'PENDING_VERIFICATION',
  'REVIEW_REQUIRED',
  'ACTIVE',
  'REJECTED',
  'EXPIRED'
);

CREATE TYPE "RiskSignalFamily" AS ENUM ('DEVICE', 'IDENTITY', 'NETWORK', 'VELOCITY');

CREATE TYPE "RiskSignalType" AS ENUM (
  'WEB_DEVICE_KEY',
  'AVLPILOT_DPOP_KEY',
  'EMAIL_ALIAS',
  'REAL_NAME',
  'IP_EXACT',
  'IP_PREFIX',
  'DEVICE_BURST',
  'IP_BURST',
  'DEVICE_UNAVAILABLE'
);

CREATE TYPE "ReviewCaseStatus" AS ENUM ('OPEN', 'RESOLVED', 'EXPIRED');

CREATE TYPE "ReviewDecision" AS ENUM (
  'CLEAR_AND_ACTIVATE',
  'REPLACE_EXISTING_ACCOUNT',
  'REJECT_APPLICATION'
);

CREATE TYPE "BreakGlassStatus" AS ENUM (
  'PENDING_REVIEW',
  'CONFIRMED',
  'OVERDUE'
);

CREATE TABLE "RegistrationApplication" (
  "id" UUID NOT NULL,
  "email" VARCHAR(320) NOT NULL,
  "passwordHash" VARCHAR(512),
  "realName" VARCHAR(80) NOT NULL,
  "displayName" VARCHAR(40) NOT NULL,
  "countryCode" CHAR(2) NOT NULL,
  "preferredSimulator" "Simulator" NOT NULL,
  "rulesAcceptedAt" TIMESTAMPTZ(3) NOT NULL,
  "status" "RegistrationApplicationStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
  "emailVerifiedAt" TIMESTAMPTZ(3),
  "riskScore" INTEGER NOT NULL DEFAULT 0,
  "riskPolicyVersion" VARCHAR(40) NOT NULL DEFAULT '2026-07-28.v1',
  "riskFamilies" "RiskSignalFamily"[] NOT NULL,
  "activatedUserId" VARCHAR(32),
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "resolvedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "RegistrationApplication_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RegistrationVerificationToken" (
  "id" UUID NOT NULL,
  "applicationId" UUID NOT NULL,
  "tokenHash" CHAR(64) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "consumedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RegistrationVerificationToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RiskSignal" (
  "id" UUID NOT NULL,
  "applicationId" UUID,
  "userId" VARCHAR(32),
  "type" "RiskSignalType" NOT NULL,
  "family" "RiskSignalFamily" NOT NULL,
  "digest" CHAR(64) NOT NULL,
  "keyVersion" VARCHAR(24) NOT NULL,
  "points" INTEGER NOT NULL,
  "confidence" INTEGER NOT NULL,
  "firstSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "reviewHold" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RiskSignal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DuplicateReviewCase" (
  "id" UUID NOT NULL,
  "applicationId" UUID NOT NULL,
  "status" "ReviewCaseStatus" NOT NULL DEFAULT 'OPEN',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "riskScore" INTEGER NOT NULL,
  "riskFamilies" "RiskSignalFamily"[] NOT NULL,
  "targetUserId" VARCHAR(32),
  "resolution" "ReviewDecision",
  "openedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "closedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "DuplicateReviewCase_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReviewMatch" (
  "id" UUID NOT NULL,
  "caseId" UUID NOT NULL,
  "riskSignalId" UUID,
  "matchedUserId" VARCHAR(32),
  "type" "RiskSignalType" NOT NULL,
  "family" "RiskSignalFamily" NOT NULL,
  "confidence" INTEGER NOT NULL,
  "summary" VARCHAR(240) NOT NULL,
  "observedFrom" TIMESTAMPTZ(3) NOT NULL,
  "observedTo" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReviewMatch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReviewRecommendation" (
  "id" UUID NOT NULL,
  "caseId" UUID NOT NULL,
  "revision" INTEGER NOT NULL,
  "decision" "ReviewDecision" NOT NULL,
  "targetUserId" VARCHAR(32),
  "reason" VARCHAR(1000) NOT NULL,
  "createdById" VARCHAR(32) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReviewRecommendation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdminWebAuthnCredential" (
  "id" VARCHAR(512) NOT NULL,
  "userId" VARCHAR(32) NOT NULL,
  "publicKey" BYTEA NOT NULL,
  "counter" BIGINT NOT NULL DEFAULT 0,
  "transports" TEXT[] NOT NULL,
  "deviceType" VARCHAR(32) NOT NULL,
  "backedUp" BOOLEAN NOT NULL DEFAULT false,
  "label" VARCHAR(80) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMPTZ(3),
  CONSTRAINT "AdminWebAuthnCredential_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReviewApproval" (
  "id" UUID NOT NULL,
  "caseId" UUID NOT NULL,
  "revision" INTEGER NOT NULL,
  "decision" "ReviewDecision" NOT NULL,
  "targetUserId" VARCHAR(32),
  "approvedById" VARCHAR(32) NOT NULL,
  "credentialId" VARCHAR(512) NOT NULL,
  "challengeDigest" CHAR(64) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReviewApproval_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AccountReviewEvent" (
  "id" BIGSERIAL NOT NULL,
  "caseId" UUID NOT NULL,
  "revision" INTEGER NOT NULL,
  "actorUserId" VARCHAR(32),
  "event" VARCHAR(80) NOT NULL,
  "payload" JSONB,
  "previousHash" CHAR(64),
  "eventHash" CHAR(64) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AccountReviewEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BreakGlassActivation" (
  "id" UUID NOT NULL,
  "caseId" UUID NOT NULL,
  "revision" INTEGER NOT NULL,
  "decision" "ReviewDecision" NOT NULL,
  "targetUserId" VARCHAR(32),
  "activatedById" VARCHAR(32) NOT NULL,
  "credentialId" VARCHAR(512) NOT NULL,
  "challengeDigest" CHAR(64) NOT NULL,
  "status" "BreakGlassStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "activatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewDueAt" TIMESTAMPTZ(3) NOT NULL,
  "reviewedById" VARCHAR(32),
  "reviewedAt" TIMESTAMPTZ(3),
  CONSTRAINT "BreakGlassActivation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RegistrationApplication_email_key" ON "RegistrationApplication"("email");
CREATE UNIQUE INDEX "RegistrationApplication_activatedUserId_key" ON "RegistrationApplication"("activatedUserId");
CREATE INDEX "RegistrationApplication_status_expiresAt_idx" ON "RegistrationApplication"("status", "expiresAt");
CREATE INDEX "RegistrationApplication_emailVerifiedAt_status_idx" ON "RegistrationApplication"("emailVerifiedAt", "status");
CREATE UNIQUE INDEX "RegistrationVerificationToken_tokenHash_key" ON "RegistrationVerificationToken"("tokenHash");
CREATE INDEX "RegistrationVerificationToken_applicationId_consumedAt_expiresAt_idx" ON "RegistrationVerificationToken"("applicationId", "consumedAt", "expiresAt");
CREATE INDEX "RegistrationVerificationToken_expiresAt_idx" ON "RegistrationVerificationToken"("expiresAt");
CREATE INDEX "RiskSignal_type_digest_expiresAt_idx" ON "RiskSignal"("type", "digest", "expiresAt");
CREATE INDEX "RiskSignal_applicationId_createdAt_idx" ON "RiskSignal"("applicationId", "createdAt");
CREATE INDEX "RiskSignal_userId_type_expiresAt_idx" ON "RiskSignal"("userId", "type", "expiresAt");
CREATE INDEX "RiskSignal_expiresAt_reviewHold_idx" ON "RiskSignal"("expiresAt", "reviewHold");
CREATE UNIQUE INDEX "DuplicateReviewCase_applicationId_key" ON "DuplicateReviewCase"("applicationId");
CREATE INDEX "DuplicateReviewCase_status_openedAt_idx" ON "DuplicateReviewCase"("status", "openedAt");
CREATE INDEX "DuplicateReviewCase_targetUserId_status_idx" ON "DuplicateReviewCase"("targetUserId", "status");
CREATE INDEX "ReviewMatch_caseId_family_idx" ON "ReviewMatch"("caseId", "family");
CREATE INDEX "ReviewMatch_matchedUserId_createdAt_idx" ON "ReviewMatch"("matchedUserId", "createdAt");
CREATE INDEX "ReviewRecommendation_caseId_revision_createdAt_idx" ON "ReviewRecommendation"("caseId", "revision", "createdAt");
CREATE UNIQUE INDEX "ReviewApproval_challengeDigest_key" ON "ReviewApproval"("challengeDigest");
CREATE UNIQUE INDEX "ReviewApproval_caseId_revision_approvedById_key" ON "ReviewApproval"("caseId", "revision", "approvedById");
CREATE INDEX "ReviewApproval_caseId_revision_decision_targetUserId_idx" ON "ReviewApproval"("caseId", "revision", "decision", "targetUserId");
CREATE UNIQUE INDEX "AccountReviewEvent_eventHash_key" ON "AccountReviewEvent"("eventHash");
CREATE INDEX "AccountReviewEvent_caseId_id_idx" ON "AccountReviewEvent"("caseId", "id");
CREATE INDEX "AccountReviewEvent_createdAt_idx" ON "AccountReviewEvent"("createdAt");
CREATE INDEX "AdminWebAuthnCredential_userId_createdAt_idx" ON "AdminWebAuthnCredential"("userId", "createdAt");
CREATE UNIQUE INDEX "BreakGlassActivation_challengeDigest_key" ON "BreakGlassActivation"("challengeDigest");
CREATE INDEX "BreakGlassActivation_status_reviewDueAt_idx" ON "BreakGlassActivation"("status", "reviewDueAt");
CREATE INDEX "BreakGlassActivation_caseId_activatedAt_idx" ON "BreakGlassActivation"("caseId", "activatedAt");

ALTER TABLE "RegistrationApplication" ADD CONSTRAINT "RegistrationApplication_activatedUserId_fkey" FOREIGN KEY ("activatedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RegistrationVerificationToken" ADD CONSTRAINT "RegistrationVerificationToken_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "RegistrationApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RiskSignal" ADD CONSTRAINT "RiskSignal_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "RegistrationApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RiskSignal" ADD CONSTRAINT "RiskSignal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DuplicateReviewCase" ADD CONSTRAINT "DuplicateReviewCase_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "RegistrationApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DuplicateReviewCase" ADD CONSTRAINT "DuplicateReviewCase_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ReviewMatch" ADD CONSTRAINT "ReviewMatch_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "DuplicateReviewCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReviewMatch" ADD CONSTRAINT "ReviewMatch_riskSignalId_fkey" FOREIGN KEY ("riskSignalId") REFERENCES "RiskSignal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ReviewMatch" ADD CONSTRAINT "ReviewMatch_matchedUserId_fkey" FOREIGN KEY ("matchedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ReviewRecommendation" ADD CONSTRAINT "ReviewRecommendation_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "DuplicateReviewCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReviewRecommendation" ADD CONSTRAINT "ReviewRecommendation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdminWebAuthnCredential" ADD CONSTRAINT "AdminWebAuthnCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReviewApproval" ADD CONSTRAINT "ReviewApproval_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "DuplicateReviewCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReviewApproval" ADD CONSTRAINT "ReviewApproval_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReviewApproval" ADD CONSTRAINT "ReviewApproval_credentialId_fkey" FOREIGN KEY ("credentialId") REFERENCES "AdminWebAuthnCredential"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AccountReviewEvent" ADD CONSTRAINT "AccountReviewEvent_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "DuplicateReviewCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AccountReviewEvent" ADD CONSTRAINT "AccountReviewEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BreakGlassActivation" ADD CONSTRAINT "BreakGlassActivation_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "DuplicateReviewCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BreakGlassActivation" ADD CONSTRAINT "BreakGlassActivation_activatedById_fkey" FOREIGN KEY ("activatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BreakGlassActivation" ADD CONSTRAINT "BreakGlassActivation_credentialId_fkey" FOREIGN KEY ("credentialId") REFERENCES "AdminWebAuthnCredential"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BreakGlassActivation" ADD CONSTRAINT "BreakGlassActivation_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION avl_reject_account_review_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'AccountReviewEvent is append-only';
END;
$$;

CREATE TRIGGER "AccountReviewEvent_append_only_update"
BEFORE UPDATE ON "AccountReviewEvent"
FOR EACH ROW EXECUTE FUNCTION avl_reject_account_review_event_mutation();

CREATE TRIGGER "AccountReviewEvent_append_only_delete"
BEFORE DELETE ON "AccountReviewEvent"
FOR EACH ROW EXECUTE FUNCTION avl_reject_account_review_event_mutation();
