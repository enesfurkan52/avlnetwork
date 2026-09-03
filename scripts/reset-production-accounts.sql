\set ON_ERROR_STOP on

BEGIN;

LOCK TABLE "User", "PilotProfile", "UserPreference", "SupportTicket",
  "RateLimitBucket" IN ACCESS EXCLUSIVE MODE;

CREATE TEMP TABLE admin_user_snapshot ON COMMIT DROP AS
SELECT *
FROM "User"
WHERE role = 'STAFF_ADMIN';

CREATE TEMP TABLE admin_profile_snapshot ON COMMIT DROP AS
SELECT profile.*
FROM "PilotProfile" AS profile
JOIN admin_user_snapshot AS admin ON admin.id = profile."userId";

CREATE TEMP TABLE admin_preference_snapshot ON COMMIT DROP AS
SELECT preference.*
FROM "UserPreference" AS preference
JOIN admin_user_snapshot AS admin ON admin.id = preference."userId";

CREATE TEMP TABLE reset_statistics ON COMMIT DROP AS
SELECT
  (SELECT count(*) FROM "User")::integer AS deleted_users,
  (SELECT count(*) FROM "SupportTicket")::integer AS deleted_support_tickets;

DO $$
BEGIN
  IF (SELECT count(*) FROM admin_user_snapshot) <> 1 THEN
    RAISE EXCEPTION
      'Account reset requires exactly one STAFF_ADMIN account; found %',
      (SELECT count(*) FROM admin_user_snapshot);
  END IF;

  IF (SELECT count(*) FROM admin_profile_snapshot) <> 1 THEN
    RAISE EXCEPTION
      'The STAFF_ADMIN account must have exactly one pilot profile; found %',
      (SELECT count(*) FROM admin_profile_snapshot);
  END IF;
END
$$;

DELETE FROM "SupportTicket";
DELETE FROM "User";
DELETE FROM "RateLimitBucket";

SELECT setval(
  pg_get_serial_sequence('"PilotProfile"', 'pilotNumber'),
  1000,
  false
);

INSERT INTO "User"
SELECT * FROM admin_user_snapshot;

INSERT INTO "PilotProfile" (
  "userId",
  "realName",
  "displayName",
  "countryCode",
  "preferredSimulator",
  "avatarUrl",
  "bio",
  "simBriefIdentifier",
  "joinedAt",
  "lastSeenAt",
  "updatedAt"
)
SELECT
  "userId",
  "realName",
  "displayName",
  "countryCode",
  "preferredSimulator",
  "avatarUrl",
  "bio",
  "simBriefIdentifier",
  "joinedAt",
  "lastSeenAt",
  "updatedAt"
FROM admin_profile_snapshot;

INSERT INTO "UserPreference"
SELECT * FROM admin_preference_snapshot;

INSERT INTO "AuditLog" (
  "userId",
  "event",
  "outcome",
  "metadata"
)
SELECT
  admin.id,
  'accounts.reset',
  'SUCCESS',
  jsonb_build_object(
    'deletedUsers', statistics.deleted_users,
    'deletedSupportTickets', statistics.deleted_support_tickets,
    'pilotIdBase', 1000
  )
FROM admin_user_snapshot AS admin
CROSS JOIN reset_statistics AS statistics;

DO $$
BEGIN
  IF (SELECT count(*) FROM "User") <> 1
    OR (SELECT count(*) FROM "User" WHERE role = 'STAFF_ADMIN' AND status = 'ACTIVE') <> 1
    OR (SELECT count(*) FROM "PilotProfile" WHERE "pilotNumber" = 1000) <> 1
  THEN
    RAISE EXCEPTION 'Post-reset account verification failed';
  END IF;
END
$$;

COMMIT;

SELECT
  user_account.email,
  profile."pilotNumber",
  user_account.role,
  user_account.status
FROM "User" AS user_account
JOIN "PilotProfile" AS profile ON profile."userId" = user_account.id;
