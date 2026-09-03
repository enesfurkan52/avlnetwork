ALTER TYPE "SupportTicketStatus" ADD VALUE IF NOT EXISTS 'WAITING_USER';
ALTER TYPE "SupportTicketStatus" ADD VALUE IF NOT EXISTS 'WAITING_STAFF';
ALTER TYPE "SupportTicketStatus" ADD VALUE IF NOT EXISTS 'MERGED';

ALTER TYPE "NotificationCategory" ADD VALUE IF NOT EXISTS 'SUPPORT';
ALTER TYPE "NotificationCategory" ADD VALUE IF NOT EXISTS 'ACCOUNT_SECURITY';

ALTER TYPE "NotificationSource" ADD VALUE IF NOT EXISTS 'SUPPORT_TICKET';
ALTER TYPE "NotificationSource" ADD VALUE IF NOT EXISTS 'ACCOUNT_REVIEW';
ALTER TYPE "NotificationSource" ADD VALUE IF NOT EXISTS 'SECURITY_EVENT';

CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL');
CREATE TYPE "NotificationImportance" AS ENUM ('NORMAL', 'IMPORTANT', 'CRITICAL');
CREATE TYPE "TicketEventType" AS ENUM (
  'CREATED',
  'MESSAGE_ADDED',
  'INTERNAL_NOTE_ADDED',
  'STATUS_CHANGED',
  'ASSIGNED',
  'TAGGED',
  'UNTAGGED',
  'MERGED',
  'REOPENED',
  'RETENTION_HOLD_CHANGED'
);
CREATE TYPE "DeploymentStatus" AS ENUM ('STARTED', 'HEALTHY', 'FAILED', 'ROLLED_BACK');

ALTER TABLE "UserPreference"
  ADD COLUMN "supportNotifications" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "SupportTicket"
  ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "firstResponseDueAt" TIMESTAMPTZ(3),
  ADD COLUMN "resolutionDueAt" TIMESTAMPTZ(3),
  ADD COLUMN "firstRespondedAt" TIMESTAMPTZ(3),
  ADD COLUMN "reopenedAt" TIMESTAMPTZ(3),
  ADD COLUMN "mergedIntoId" UUID,
  ADD COLUMN "retentionExpiresAt" TIMESTAMPTZ(3),
  ADD COLUMN "retentionHoldUntil" TIMESTAMPTZ(3),
  ADD COLUMN "retentionHoldReason" VARCHAR(500);

ALTER TABLE "TicketAttachment"
  ADD COLUMN "retentionExpiresAt" TIMESTAMPTZ(3);
CREATE INDEX "TicketAttachment_retentionExpiresAt_idx"
  ON "TicketAttachment"("retentionExpiresAt");
UPDATE "TicketAttachment"
SET "retentionExpiresAt" = "createdAt" + INTERVAL '180 days'
WHERE "retentionExpiresAt" IS NULL;

CREATE INDEX "SupportTicket_status_severity_updatedAt_idx"
  ON "SupportTicket"("status", "severity", "updatedAt");
CREATE INDEX "SupportTicket_retentionExpiresAt_status_idx"
  ON "SupportTicket"("retentionExpiresAt", "status");
UPDATE "SupportTicket"
SET "retentionExpiresAt" = COALESCE("resolvedAt", "updatedAt") + INTERVAL '365 days'
WHERE "status" = 'CLOSED' AND "retentionExpiresAt" IS NULL;

CREATE TABLE "TicketTag" (
  "id" UUID NOT NULL,
  "name" VARCHAR(40) NOT NULL,
  "color" VARCHAR(16) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TicketTag_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TicketTag_name_key" ON "TicketTag"("name");

CREATE TABLE "SupportTicketTag" (
  "ticketId" UUID NOT NULL,
  "tagId" UUID NOT NULL,
  "assignedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupportTicketTag_pkey" PRIMARY KEY ("ticketId", "tagId"),
  CONSTRAINT "SupportTicketTag_ticketId_fkey"
    FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE,
  CONSTRAINT "SupportTicketTag_tagId_fkey"
    FOREIGN KEY ("tagId") REFERENCES "TicketTag"("id") ON DELETE CASCADE
);
CREATE INDEX "SupportTicketTag_tagId_ticketId_idx"
  ON "SupportTicketTag"("tagId", "ticketId");

CREATE TABLE "TicketEvent" (
  "id" UUID NOT NULL,
  "ticketId" UUID NOT NULL,
  "actorUserId" VARCHAR(32),
  "type" "TicketEventType" NOT NULL,
  "snapshot" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TicketEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TicketEvent_ticketId_fkey"
    FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE
);
CREATE INDEX "TicketEvent_ticketId_createdAt_idx"
  ON "TicketEvent"("ticketId", "createdAt");
CREATE INDEX "TicketEvent_type_createdAt_idx"
  ON "TicketEvent"("type", "createdAt");

CREATE OR REPLACE FUNCTION prevent_ticket_event_mutation()
RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (
    SELECT 1 FROM "SupportTicket" WHERE "id" = OLD."ticketId"
  ) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'TicketEvent is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "TicketEvent_append_only_update"
BEFORE UPDATE ON "TicketEvent"
FOR EACH ROW EXECUTE FUNCTION prevent_ticket_event_mutation();

CREATE TRIGGER "TicketEvent_append_only_delete"
BEFORE DELETE ON "TicketEvent"
FOR EACH ROW EXECUTE FUNCTION prevent_ticket_event_mutation();

CREATE TABLE "TicketMacro" (
  "id" UUID NOT NULL,
  "title" VARCHAR(80) NOT NULL,
  "body" VARCHAR(4000) NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdById" VARCHAR(32),
  "updatedById" VARCHAR(32),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "TicketMacro_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TicketMacro_title_key" ON "TicketMacro"("title");
CREATE INDEX "TicketMacro_active_title_idx" ON "TicketMacro"("active", "title");

DROP INDEX IF EXISTS "Notification_sourceType_sourceId_key";
ALTER TABLE "Notification"
  ADD COLUMN "recipientUserId" VARCHAR(32),
  ADD COLUMN "channel" "NotificationChannel" NOT NULL DEFAULT 'IN_APP',
  ADD COLUMN "importance" "NotificationImportance" NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN "critical" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "expiresAt" TIMESTAMPTZ(3),
  ADD CONSTRAINT "Notification_recipientUserId_fkey"
    FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE CASCADE;

CREATE INDEX "Notification_sourceType_sourceId_idx"
  ON "Notification"("sourceType", "sourceId");
CREATE UNIQUE INDEX "Notification_global_source_key"
  ON "Notification"("sourceType", "sourceId")
  WHERE "recipientUserId" IS NULL;
CREATE UNIQUE INDEX "Notification_recipient_source_key"
  ON "Notification"("sourceType", "sourceId", "recipientUserId")
  WHERE "recipientUserId" IS NOT NULL;
CREATE INDEX "Notification_recipientUserId_archivedAt_publishedAt_idx"
  ON "Notification"("recipientUserId", "archivedAt", "publishedAt");
CREATE INDEX "Notification_expiresAt_archivedAt_idx"
  ON "Notification"("expiresAt", "archivedAt");

CREATE TABLE "RetentionHold" (
  "id" UUID NOT NULL,
  "resourceType" VARCHAR(40) NOT NULL,
  "resourceId" VARCHAR(64) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "createdById" VARCHAR(32) NOT NULL,
  "startsAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "releasedAt" TIMESTAMPTZ(3),
  "releasedById" VARCHAR(32),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RetentionHold_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RetentionHold_resourceType_resourceId_releasedAt_idx"
  ON "RetentionHold"("resourceType", "resourceId", "releasedAt");
CREATE INDEX "RetentionHold_expiresAt_releasedAt_idx"
  ON "RetentionHold"("expiresAt", "releasedAt");

CREATE TABLE "OperationalMetricRollup" (
  "id" UUID NOT NULL,
  "bucketStart" TIMESTAMPTZ(3) NOT NULL,
  "service" VARCHAR(32) NOT NULL,
  "metric" VARCHAR(80) NOT NULL,
  "dimensionsHash" CHAR(64) NOT NULL,
  "dimensions" JSONB NOT NULL DEFAULT '{}',
  "sampleCount" INTEGER NOT NULL,
  "sum" DOUBLE PRECISION NOT NULL,
  "minimum" DOUBLE PRECISION NOT NULL,
  "maximum" DOUBLE PRECISION NOT NULL,
  "p95" DOUBLE PRECISION,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OperationalMetricRollup_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OperationalMetricRollup_bucket_service_metric_dimensions_key"
  ON "OperationalMetricRollup"("bucketStart", "service", "metric", "dimensionsHash");
CREATE INDEX "OperationalMetricRollup_service_metric_bucketStart_idx"
  ON "OperationalMetricRollup"("service", "metric", "bucketStart");
CREATE INDEX "OperationalMetricRollup_expiresAt_idx"
  ON "OperationalMetricRollup"("expiresAt");

CREATE TABLE "DeploymentRecord" (
  "id" UUID NOT NULL,
  "service" VARCHAR(32) NOT NULL,
  "imageTag" VARCHAR(160) NOT NULL,
  "commitSha" VARCHAR(64) NOT NULL,
  "migrationChecksum" VARCHAR(128),
  "status" "DeploymentStatus" NOT NULL,
  "details" JSONB NOT NULL DEFAULT '{}',
  "deployedBy" VARCHAR(80),
  "deployedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DeploymentRecord_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DeploymentRecord_service_deployedAt_idx"
  ON "DeploymentRecord"("service", "deployedAt");
CREATE INDEX "DeploymentRecord_status_deployedAt_idx"
  ON "DeploymentRecord"("status", "deployedAt");
