ALTER TYPE "AccountStatus" ADD VALUE IF NOT EXISTS 'DISABLED';
ALTER TYPE "AccountStatus" ADD VALUE IF NOT EXISTS 'DELETED';

CREATE TYPE "BanScope" AS ENUM ('ACCOUNT', 'NETWORK');
CREATE TYPE "RefreshTokenStatus" AS ENUM ('CURRENT', 'USED', 'REVOKED');
CREATE TYPE "FlightPlanStatus" AS ENUM ('DRAFT', 'FILED', 'CANCELLED', 'COMPLETED', 'DIVERTED');

ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMPTZ(3);
ALTER TABLE "Session"
  ADD COLUMN "clientVersion" VARCHAR(32),
  ADD COLUMN "clientInstanceHash" CHAR(64);

CREATE TABLE "SessionRefreshToken" (
  "id" UUID NOT NULL,
  "sessionId" UUID NOT NULL,
  "tokenHash" CHAR(64) NOT NULL,
  "status" "RefreshTokenStatus" NOT NULL DEFAULT 'CURRENT',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "usedAt" TIMESTAMPTZ(3),
  CONSTRAINT "SessionRefreshToken_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SessionRefreshToken_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SessionRefreshToken_tokenHash_key" ON "SessionRefreshToken"("tokenHash");
CREATE INDEX "SessionRefreshToken_sessionId_status_idx" ON "SessionRefreshToken"("sessionId", "status");

INSERT INTO "SessionRefreshToken" ("id", "sessionId", "tokenHash", "status", "createdAt")
SELECT gen_random_uuid(), "id", "refreshTokenHash", 'CURRENT', "createdAt" FROM "Session";
INSERT INTO "SessionRefreshToken" ("id", "sessionId", "tokenHash", "status", "createdAt", "usedAt")
SELECT gen_random_uuid(), "id", "previousRefreshTokenHash", 'USED', "createdAt", "lastRefreshedAt"
FROM "Session" WHERE "previousRefreshTokenHash" IS NOT NULL
ON CONFLICT ("tokenHash") DO NOTHING;

CREATE TABLE "Ban" (
  "id" UUID NOT NULL,
  "userId" VARCHAR(32) NOT NULL,
  "scope" "BanScope" NOT NULL,
  "reasonCode" VARCHAR(80) NOT NULL,
  "startsAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3),
  "revokedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Ban_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Ban_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Ban_userId_scope_revokedAt_expiresAt_idx" ON "Ban"("userId", "scope", "revokedAt", "expiresAt");

CREATE SEQUENCE "FlightPlan_reference_seq" START WITH 1;

CREATE TABLE "FlightPlan" (
  "id" UUID NOT NULL,
  "reference" VARCHAR(32),
  "userId" VARCHAR(32) NOT NULL,
  "status" "FlightPlanStatus" NOT NULL DEFAULT 'DRAFT',
  "callsign" VARCHAR(10) NOT NULL,
  "flightNumber" VARCHAR(10),
  "aircraftIcao" VARCHAR(4) NOT NULL,
  "airlineIcao" VARCHAR(3),
  "registration" VARCHAR(12),
  "wakeCategory" CHAR(1),
  "flightRules" CHAR(1) NOT NULL,
  "typeOfFlight" CHAR(1) NOT NULL,
  "numberOfAircraft" INTEGER,
  "equipmentCode" VARCHAR(32),
  "surveillanceCapability" VARCHAR(32),
  "navigationCapabilities" VARCHAR(128),
  "performanceCategory" VARCHAR(16),
  "dataLinkCapability" VARCHAR(64),
  "adsbCapability" VARCHAR(64),
  "selcal" VARCHAR(8),
  "modeSAddress" VARCHAR(6),
  "pbnCode" VARCHAR(64),
  "departure" CHAR(4) NOT NULL,
  "destination" CHAR(4) NOT NULL,
  "alternate" CHAR(4),
  "secondaryAlternate" CHAR(4),
  "eobtUtc" CHAR(4),
  "estimatedEnrouteTime" CHAR(4),
  "fuelEndurance" CHAR(4),
  "personsOnBoard" INTEGER,
  "cruiseAltitudeFt" INTEGER,
  "cruiseSpeedKts" INTEGER,
  "departureRunway" VARCHAR(8),
  "arrivalRunway" VARCHAR(8),
  "sid" VARCHAR(16),
  "star" VARCHAR(16),
  "approach" VARCHAR(16),
  "routeRemarks" VARCHAR(500) NOT NULL DEFAULT '',
  "route" VARCHAR(700) NOT NULL,
  "remarks" VARCHAR(500) NOT NULL DEFAULT '',
  "advancedIcao" JSONB NOT NULL,
  "voiceCapability" VARCHAR(16) NOT NULL,
  "preferredLanguage" VARCHAR(40),
  "simulator" VARCHAR(16),
  "modelMatchingStatus" VARCHAR(16),
  "networkRulesAccepted" BOOLEAN NOT NULL,
  "pilotClientEligibility" VARCHAR(16),
  "filedAt" TIMESTAMPTZ(3),
  "cancelledAt" TIMESTAMPTZ(3),
  "completedAt" TIMESTAMPTZ(3),
  "departedAt" TIMESTAMPTZ(3),
  "arrivedAt" TIMESTAMPTZ(3),
  "durationMinutes" INTEGER,
  "distanceNm" INTEGER,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "FlightPlan_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FlightPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FlightPlan_callsign_format" CHECK ("callsign" ~ '^[A-Z0-9]{2,10}$'),
  CONSTRAINT "FlightPlan_aircraft_format" CHECK ("aircraftIcao" ~ '^[A-Z0-9]{2,4}$'),
  CONSTRAINT "FlightPlan_airports_format" CHECK ("departure" ~ '^[A-Z]{4}$' AND "destination" ~ '^[A-Z]{4}$')
);
CREATE UNIQUE INDEX "FlightPlan_reference_key" ON "FlightPlan"("reference");
CREATE INDEX "FlightPlan_userId_status_updatedAt_idx" ON "FlightPlan"("userId", "status", "updatedAt");
CREATE INDEX "FlightPlan_status_filedAt_idx" ON "FlightPlan"("status", "filedAt");
CREATE UNIQUE INDEX "FlightPlan_one_draft_per_user" ON "FlightPlan"("userId") WHERE "status" = 'DRAFT';
CREATE UNIQUE INDEX "FlightPlan_one_filed_per_user" ON "FlightPlan"("userId") WHERE "status" = 'FILED';

CREATE FUNCTION prevent_flight_plan_identity_change() RETURNS trigger AS $$
BEGIN
  IF NEW."userId" <> OLD."userId" OR (OLD."reference" IS NOT NULL AND NEW."reference" IS DISTINCT FROM OLD."reference") THEN
    RAISE EXCEPTION 'Flight plan owner and reference are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "FlightPlan_identity_immutable"
BEFORE UPDATE OF "userId", "reference" ON "FlightPlan"
FOR EACH ROW EXECUTE FUNCTION prevent_flight_plan_identity_change();

CREATE TABLE "NetworkSessionRecord" (
  "id" UUID NOT NULL,
  "userId" VARCHAR(32) NOT NULL,
  "flightPlanId" UUID NOT NULL,
  "authSessionId" UUID,
  "callsign" VARCHAR(10) NOT NULL,
  "aircraftIcao" VARCHAR(4) NOT NULL,
  "simulator" VARCHAR(32) NOT NULL,
  "clientVersion" VARCHAR(32) NOT NULL,
  "clientInstanceHash" CHAR(64) NOT NULL,
  "startedAt" TIMESTAMPTZ(3) NOT NULL,
  "endedAt" TIMESTAMPTZ(3) NOT NULL,
  "endReason" VARCHAR(80) NOT NULL,
  "durationSeconds" INTEGER NOT NULL,
  "distanceNm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "finalLatitude" DOUBLE PRECISION,
  "finalLongitude" DOUBLE PRECISION,
  "finalAltitudeFt" DOUBLE PRECISION,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NetworkSessionRecord_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NetworkSessionRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "NetworkSessionRecord_flightPlanId_fkey" FOREIGN KEY ("flightPlanId") REFERENCES "FlightPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "NetworkSessionRecord_userId_endedAt_idx" ON "NetworkSessionRecord"("userId", "endedAt");
CREATE INDEX "NetworkSessionRecord_flightPlanId_endedAt_idx" ON "NetworkSessionRecord"("flightPlanId", "endedAt");

CREATE TABLE "ClientPolicy" (
  "id" VARCHAR(40) NOT NULL,
  "minimumVersion" VARCHAR(32) NOT NULL,
  "latestVersion" VARCHAR(32) NOT NULL,
  "downloadUrl" VARCHAR(2048),
  "message" VARCHAR(240),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ClientPolicy_pkey" PRIMARY KEY ("id")
);
INSERT INTO "ClientPolicy" ("id", "minimumVersion", "latestVersion", "message", "updatedAt")
VALUES ('avlpilot-stable', '1.0.0', '1.0.0', NULL, CURRENT_TIMESTAMP);
