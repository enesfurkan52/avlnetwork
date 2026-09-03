CREATE TYPE "UserRole" AS ENUM ('PILOT', 'STAFF_ADMIN');
CREATE TYPE "PublicationStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "AnnouncementCategory" AS ENUM ('NETWORK', 'CLIENT', 'OPERATIONS', 'MAINTENANCE', 'COMMUNITY');
CREATE TYPE "ReleaseChannel" AS ENUM ('STABLE');
CREATE TYPE "FaqCategory" AS ENUM ('ACCOUNT', 'PILOT_CLIENT', 'FLIGHT_OPERATIONS', 'RULES', 'TECHNICAL');
CREATE TYPE "SupportTicketType" AS ENUM ('CONTACT', 'ISSUE');
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');
CREATE TYPE "SupportTicketSeverity" AS ENUM ('LOW', 'NORMAL', 'HIGH');
CREATE TYPE "NotificationCategory" AS ENUM ('NETWORK_ANNOUNCEMENT', 'CLIENT_UPDATE', 'OPERATIONS_NOTICE', 'COMMUNITY');
CREATE TYPE "NotificationSource" AS ENUM ('ANNOUNCEMENT', 'CLIENT_RELEASE');

ALTER TABLE "User" ADD COLUMN "role" "UserRole" NOT NULL DEFAULT 'PILOT';

CREATE TABLE "UserPreference" (
  "userId" VARCHAR(32) NOT NULL,
  "networkAnnouncements" BOOLEAN NOT NULL DEFAULT true,
  "clientUpdates" BOOLEAN NOT NULL DEFAULT true,
  "operationsNotices" BOOLEAN NOT NULL DEFAULT true,
  "communityDigest" BOOLEAN NOT NULL DEFAULT false,
  "profileDiscoverable" BOOLEAN NOT NULL DEFAULT true,
  "showFlightStatistics" BOOLEAN NOT NULL DEFAULT true,
  "showFlightHistory" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "UserPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Announcement" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "slug" VARCHAR(120) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "excerpt" VARCHAR(320) NOT NULL,
  "category" "AnnouncementCategory" NOT NULL,
  "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
  "authorLabel" VARCHAR(80) NOT NULL DEFAULT 'AVL Network Operations',
  "content" JSONB NOT NULL,
  "featured" BOOLEAN NOT NULL DEFAULT false,
  "createdById" VARCHAR(32),
  "updatedById" VARCHAR(32),
  "publishedAt" TIMESTAMPTZ(3),
  "archivedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Announcement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Announcement_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Announcement_slug_key" ON "Announcement"("slug");
CREATE INDEX "Announcement_status_publishedAt_idx" ON "Announcement"("status", "publishedAt");
CREATE INDEX "Announcement_category_status_publishedAt_idx" ON "Announcement"("category", "status", "publishedAt");

CREATE TABLE "AnnouncementRead" (
  "userId" VARCHAR(32) NOT NULL,
  "announcementId" UUID NOT NULL,
  "readAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AnnouncementRead_pkey" PRIMARY KEY ("userId", "announcementId"),
  CONSTRAINT "AnnouncementRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnnouncementRead_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "Announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AnnouncementRead_announcementId_readAt_idx" ON "AnnouncementRead"("announcementId", "readAt");

CREATE TABLE "ClientRelease" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "version" VARCHAR(32) NOT NULL,
  "channel" "ReleaseChannel" NOT NULL DEFAULT 'STABLE',
  "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
  "minimumSupportedVersion" VARCHAR(32) NOT NULL,
  "platform" VARCHAR(24) NOT NULL DEFAULT 'windows',
  "architecture" VARCHAR(16) NOT NULL DEFAULT 'x64',
  "fileSizeMb" INTEGER,
  "downloadUrl" VARCHAR(2048),
  "changelog" JSONB NOT NULL,
  "requirements" JSONB NOT NULL,
  "installationSteps" JSONB NOT NULL,
  "createdById" VARCHAR(32),
  "updatedById" VARCHAR(32),
  "publishedAt" TIMESTAMPTZ(3),
  "archivedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ClientRelease_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClientRelease_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "ClientRelease_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClientRelease_version_key" ON "ClientRelease"("version");
CREATE INDEX "ClientRelease_status_publishedAt_idx" ON "ClientRelease"("status", "publishedAt");
CREATE INDEX "ClientRelease_channel_status_publishedAt_idx" ON "ClientRelease"("channel", "status", "publishedAt");

CREATE TABLE "FaqArticle" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "slug" VARCHAR(120) NOT NULL,
  "category" "FaqCategory" NOT NULL,
  "question" VARCHAR(240) NOT NULL,
  "content" JSONB NOT NULL,
  "keywords" TEXT[] NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
  "createdById" VARCHAR(32),
  "updatedById" VARCHAR(32),
  "publishedAt" TIMESTAMPTZ(3),
  "archivedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "FaqArticle_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FaqArticle_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "FaqArticle_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FaqArticle_slug_key" ON "FaqArticle"("slug");
CREATE INDEX "FaqArticle_status_sortOrder_idx" ON "FaqArticle"("status", "sortOrder");
CREATE INDEX "FaqArticle_category_status_sortOrder_idx" ON "FaqArticle"("category", "status", "sortOrder");

CREATE TABLE "SupportTicket" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "reference" VARCHAR(32) NOT NULL,
  "userId" VARCHAR(32),
  "requesterName" VARCHAR(80) NOT NULL,
  "requesterEmail" VARCHAR(320) NOT NULL,
  "type" "SupportTicketType" NOT NULL,
  "category" "FaqCategory",
  "area" VARCHAR(40),
  "severity" "SupportTicketSeverity" NOT NULL DEFAULT 'NORMAL',
  "subject" VARCHAR(160) NOT NULL,
  "body" VARCHAR(8000) NOT NULL,
  "stepsToReproduce" VARCHAR(4000),
  "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
  "internalNote" VARCHAR(4000),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "resolvedAt" TIMESTAMPTZ(3),
  CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupportTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SupportTicket_reference_key" ON "SupportTicket"("reference");
CREATE INDEX "SupportTicket_userId_createdAt_idx" ON "SupportTicket"("userId", "createdAt");
CREATE INDEX "SupportTicket_status_createdAt_idx" ON "SupportTicket"("status", "createdAt");
CREATE INDEX "SupportTicket_requesterEmail_createdAt_idx" ON "SupportTicket"("requesterEmail", "createdAt");

CREATE TABLE "Notification" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "sourceType" "NotificationSource" NOT NULL,
  "sourceId" UUID NOT NULL,
  "category" "NotificationCategory" NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "description" VARCHAR(320) NOT NULL,
  "href" VARCHAR(2048) NOT NULL,
  "publishedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "archivedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Notification_sourceType_sourceId_key" ON "Notification"("sourceType", "sourceId");
CREATE INDEX "Notification_archivedAt_publishedAt_idx" ON "Notification"("archivedAt", "publishedAt");
CREATE INDEX "Notification_category_archivedAt_publishedAt_idx" ON "Notification"("category", "archivedAt", "publishedAt");

CREATE TABLE "NotificationRead" (
  "userId" VARCHAR(32) NOT NULL,
  "notificationId" UUID NOT NULL,
  "readAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NotificationRead_pkey" PRIMARY KEY ("userId", "notificationId"),
  CONSTRAINT "NotificationRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "NotificationRead_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "NotificationRead_notificationId_readAt_idx" ON "NotificationRead"("notificationId", "readAt");
