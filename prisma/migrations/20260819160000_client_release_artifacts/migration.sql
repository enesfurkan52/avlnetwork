ALTER TABLE "AdminTotpCredential"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "AdminTotpRecoveryCode"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

CREATE TABLE "ClientReleaseArtifact" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "releaseId" UUID NOT NULL,
  "platform" VARCHAR(24) NOT NULL,
  "architecture" VARCHAR(16) NOT NULL,
  "packageType" VARCHAR(32) NOT NULL,
  "url" VARCHAR(2048) NOT NULL,
  "fileName" VARCHAR(255) NOT NULL,
  "sizeBytes" BIGINT,
  "sha256" CHAR(64),
  "signatureUrl" VARCHAR(2048),
  "repositoryUrl" VARCHAR(2048),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ClientReleaseArtifact_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClientReleaseArtifact_releaseId_fkey"
    FOREIGN KEY ("releaseId") REFERENCES "ClientRelease"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ClientReleaseArtifact_releaseId_platform_architecture_packageType_key"
  ON "ClientReleaseArtifact"("releaseId", "platform", "architecture", "packageType");
CREATE INDEX "ClientReleaseArtifact_platform_architecture_packageType_idx"
  ON "ClientReleaseArtifact"("platform", "architecture", "packageType");
CREATE INDEX "ClientReleaseArtifact_releaseId_idx"
  ON "ClientReleaseArtifact"("releaseId");

INSERT INTO "ClientReleaseArtifact" (
  "releaseId", "platform", "architecture", "packageType", "url",
  "fileName", "sizeBytes", "sha256", "signatureUrl", "repositoryUrl"
)
SELECT
  "id",
  'windows',
  'x64',
  'windowsInstaller',
  "downloadUrl",
  regexp_replace("downloadUrl", '^.*/', ''),
  CASE WHEN "fileSizeMb" IS NULL THEN NULL ELSE "fileSizeMb"::BIGINT * 1048576 END,
  NULL,
  NULL,
  NULL
FROM "ClientRelease"
WHERE "downloadUrl" IS NOT NULL;
