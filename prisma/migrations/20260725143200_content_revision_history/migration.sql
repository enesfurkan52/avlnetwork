CREATE TABLE "ContentRevision" (
  "id" UUID NOT NULL,
  "resourceType" VARCHAR(24) NOT NULL,
  "resourceId" UUID NOT NULL,
  "revision" INTEGER NOT NULL,
  "action" VARCHAR(40) NOT NULL,
  "snapshot" JSONB NOT NULL,
  "createdById" VARCHAR(32),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContentRevision_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ContentRevision_resourceType_resourceId_revision_key"
  ON "ContentRevision"("resourceType", "resourceId", "revision");

CREATE INDEX "ContentRevision_resourceType_resourceId_createdAt_idx"
  ON "ContentRevision"("resourceType", "resourceId", "createdAt");
