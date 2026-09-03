\set ON_ERROR_STOP on
\timing on

\echo 'admin_users_default_page'
EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS)
SELECT "id", "email", "status", "role", "createdAt"
FROM "User"
WHERE "deletedAt" IS NULL
ORDER BY "createdAt" DESC, "id" DESC
LIMIT 51;

\echo 'admin_active_sessions'
EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS)
SELECT count(*)
FROM "Session"
WHERE "revokedAt" IS NULL
  AND "expiresAt" > CURRENT_TIMESTAMP;

\echo 'admin_open_tickets'
EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS)
SELECT count(*)
FROM "SupportTicket"
WHERE "status" IN ('OPEN', 'IN_PROGRESS', 'WAITING_STAFF', 'WAITING_USER');

\echo 'admin_overdue_tickets'
EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS)
SELECT count(*)
FROM "SupportTicket"
WHERE "status" IN ('OPEN', 'IN_PROGRESS', 'WAITING_STAFF')
  AND "resolutionDueAt" < CURRENT_TIMESTAMP;

\echo 'admin_active_flight_plans'
EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS)
SELECT count(*)
FROM "FlightPlan"
WHERE "status" = 'FILED'
  AND "completedAt" IS NULL
  AND "cancelledAt" IS NULL;

\echo 'admin_auth_failures_30d'
EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS)
SELECT count(*)
FROM "AuditLog"
WHERE "createdAt" >= CURRENT_TIMESTAMP - INTERVAL '30 days'
  AND "outcome" IN ('FAILURE', 'DENIED')
  AND "event" IN (
    'LOGIN_FAILED',
    'AVLPILOT_LOGIN_FAILED',
    'TOKEN_REUSE_DETECTED',
    'ADMIN_ACCESS_DENIED'
  );

\echo 'admin_rate_limit_events_30d'
EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS)
SELECT count(*)
FROM "AuditLog"
WHERE "createdAt" >= CURRENT_TIMESTAMP - INTERVAL '30 days'
  AND "event" LIKE '%RATE_LIMIT%';

\echo 'admin_ticket_status_groups'
EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS)
SELECT "status", count(*)
FROM "SupportTicket"
GROUP BY "status";

\echo 'admin_latest_deployments'
EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS)
SELECT DISTINCT ON ("service")
  "service", "imageTag", "commitSha", "status", "deployedAt"
FROM "DeploymentRecord"
ORDER BY "service", "deployedAt" DESC
LIMIT 8;

\echo 'admin_operational_metrics_30d'
EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS)
SELECT "bucketStart", "service", "metric", "sampleCount",
  "minimum", "maximum", "p95"
FROM "OperationalMetricRollup"
WHERE "bucketStart" >= CURRENT_TIMESTAMP - INTERVAL '30 days'
  AND "expiresAt" > CURRENT_TIMESTAMP
ORDER BY "bucketStart" ASC
LIMIT 720;
