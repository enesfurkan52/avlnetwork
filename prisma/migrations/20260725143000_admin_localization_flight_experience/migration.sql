ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'USER_ADMIN';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'CONTENT_EDITOR';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPPORT_AGENT';

ALTER TABLE "Announcement"
  ADD COLUMN "sourceLocale" CHAR(2) NOT NULL DEFAULT 'en',
  ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN "translationStatus" VARCHAR(24) NOT NULL DEFAULT 'ORIGINAL',
  ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "FaqArticle"
  ADD COLUMN "sourceLocale" CHAR(2) NOT NULL DEFAULT 'en',
  ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN "translationStatus" VARCHAR(24) NOT NULL DEFAULT 'ORIGINAL',
  ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "SupportTicket"
  ADD COLUMN "assignedToId" VARCHAR(32),
  ADD COLUMN "requesterLastReadAt" TIMESTAMPTZ(3),
  ADD COLUMN "staffLastReadAt" TIMESTAMPTZ(3);

ALTER TABLE "SupportTicket"
  ADD CONSTRAINT "SupportTicket_assignedToId_fkey"
  FOREIGN KEY ("assignedToId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "SupportTicket_assignedToId_status_updatedAt_idx"
  ON "SupportTicket"("assignedToId", "status", "updatedAt");

CREATE TABLE "TicketMessage" (
  "id" UUID NOT NULL,
  "ticketId" UUID NOT NULL,
  "authorUserId" VARCHAR(32),
  "body" VARCHAR(8000) NOT NULL,
  "internal" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "editedAt" TIMESTAMPTZ(3),
  CONSTRAINT "TicketMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TicketMessage_ticketId_fkey"
    FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TicketMessage_authorUserId_fkey"
    FOREIGN KEY ("authorUserId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "TicketMessage_ticketId_createdAt_idx"
  ON "TicketMessage"("ticketId", "createdAt");

CREATE TABLE "TicketAttachment" (
  "id" UUID NOT NULL,
  "messageId" UUID NOT NULL,
  "objectKey" VARCHAR(240) NOT NULL,
  "contentType" VARCHAR(32) NOT NULL,
  "byteLength" INTEGER NOT NULL,
  "width" INTEGER,
  "height" INTEGER,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TicketAttachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TicketAttachment_messageId_fkey"
    FOREIGN KEY ("messageId") REFERENCES "TicketMessage"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "TicketAttachment_objectKey_key"
  ON "TicketAttachment"("objectKey");
CREATE INDEX "TicketAttachment_messageId_idx"
  ON "TicketAttachment"("messageId");

CREATE TABLE "ManagedPage" (
  "id" UUID NOT NULL,
  "slug" VARCHAR(120) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "content" JSONB NOT NULL,
  "sourceLocale" CHAR(2) NOT NULL DEFAULT 'en',
  "translations" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "translationStatus" VARCHAR(24) NOT NULL DEFAULT 'ORIGINAL',
  "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdById" VARCHAR(32),
  "updatedById" VARCHAR(32),
  "publishedAt" TIMESTAMPTZ(3),
  "archivedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ManagedPage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ManagedPage_slug_key" ON "ManagedPage"("slug");
CREATE INDEX "ManagedPage_status_updatedAt_idx"
  ON "ManagedPage"("status", "updatedAt");

ALTER TABLE "FlightPlan"
  ADD COLUMN "divertedAt" TIMESTAMPTZ(3);

ALTER TABLE "NetworkSessionRecord"
  ADD COLUMN "actualAircraftIcao" VARCHAR(4),
  ADD COLUMN "aircraftTitle" VARCHAR(160),
  ADD COLUMN "airlineIcao" VARCHAR(3),
  ADD COLUMN "livery" VARCHAR(160),
ADD COLUMN "lifecycleOutcome" VARCHAR(24);

ALTER TABLE "Ban" ADD COLUMN "revokedByUserId" VARCHAR(32);
