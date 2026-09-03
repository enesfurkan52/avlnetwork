CREATE TABLE "AdminTotpCredential" (
    "id" UUID NOT NULL,
    "userId" VARCHAR(32) NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "secretCiphertext" BYTEA,
    "secretNonce" BYTEA,
    "secretAuthTag" BYTEA,
    "secretKeyVersion" VARCHAR(24),
    "lastUsedCounter" BIGINT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "enabledAt" TIMESTAMPTZ(3),
    "disabledAt" TIMESTAMPTZ(3),
    "lastUsedAt" TIMESTAMPTZ(3),

    CONSTRAINT "AdminTotpCredential_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdminTotpRecoveryCode" (
    "id" UUID NOT NULL,
    "credentialId" UUID NOT NULL,
    "codeHash" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consumedAt" TIMESTAMPTZ(3),

    CONSTRAINT "AdminTotpRecoveryCode_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ReviewApproval" ALTER COLUMN "credentialId" DROP NOT NULL;
ALTER TABLE "ReviewApproval" ADD COLUMN "totpCredentialId" UUID;
ALTER TABLE "BreakGlassActivation" ALTER COLUMN "credentialId" DROP NOT NULL;
ALTER TABLE "BreakGlassActivation" ADD COLUMN "totpCredentialId" UUID;

CREATE UNIQUE INDEX "AdminTotpCredential_userId_key" ON "AdminTotpCredential"("userId");
CREATE INDEX "AdminTotpCredential_enabledAt_disabledAt_idx" ON "AdminTotpCredential"("enabledAt", "disabledAt");
CREATE UNIQUE INDEX "AdminTotpRecoveryCode_codeHash_key" ON "AdminTotpRecoveryCode"("codeHash");
CREATE INDEX "AdminTotpRecoveryCode_credentialId_consumedAt_idx" ON "AdminTotpRecoveryCode"("credentialId", "consumedAt");
CREATE INDEX "ReviewApproval_totpCredentialId_idx" ON "ReviewApproval"("totpCredentialId");
CREATE INDEX "BreakGlassActivation_totpCredentialId_idx" ON "BreakGlassActivation"("totpCredentialId");

ALTER TABLE "AdminTotpCredential" ADD CONSTRAINT "AdminTotpCredential_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdminTotpRecoveryCode" ADD CONSTRAINT "AdminTotpRecoveryCode_credentialId_fkey"
  FOREIGN KEY ("credentialId") REFERENCES "AdminTotpCredential"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReviewApproval" ADD CONSTRAINT "ReviewApproval_totpCredentialId_fkey"
  FOREIGN KEY ("totpCredentialId") REFERENCES "AdminTotpCredential"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BreakGlassActivation" ADD CONSTRAINT "BreakGlassActivation_totpCredentialId_fkey"
  FOREIGN KEY ("totpCredentialId") REFERENCES "AdminTotpCredential"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
