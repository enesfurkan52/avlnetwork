#!/usr/bin/env bash
set -euo pipefail

project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}
case "$project_dir" in
  /home/ubuntu/avl-network) ;;
  *)
    echo "Refusing unexpected project directory: $project_dir" >&2
    exit 1
    ;;
esac

cd "$project_dir"
temporary_directory=$(mktemp -d)
cleanup() {
  rm -f "$temporary_directory/maintenance.html"
  rmdir "$temporary_directory" >/dev/null 2>&1 || true
}
trap cleanup EXIT

compose=(
  sudo docker compose
  --env-file .env.production
  -f docker-compose.prod.yml
)

"${compose[@]}" exec -T app node - \
  <"$project_dir/deploy/verify-security-release.mjs"

"${compose[@]}" exec -T postgres sh -ec \
  'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At' <<'SQL'
SELECT 'users=' || count(*) FROM "User";
SELECT 'client_policy=' || "minimumVersion" || '/' || "latestVersion"
FROM "ClientPolicy"
LIMIT 1;
SELECT 'security_migration=' || count(*)
FROM _prisma_migrations
WHERE migration_name = '20260727193000_avlpilot_proof_of_possession';
SELECT 'account_review_migration=' || count(*)
FROM _prisma_migrations
WHERE migration_name = '20260728143000_single_account_review';
SELECT 'operations_migration=' || count(*)
FROM _prisma_migrations
WHERE migration_name = '20260728213000_professional_operations_expand';
SELECT 'healthy_deployments=' || count(*)
FROM "DeploymentRecord"
WHERE status = 'HEALTHY';
SQL

external_main=$(
  curl --silent --show-error \
    --output "$temporary_directory/maintenance.html" \
    --write-out '%{http_code}' https://aviation-lounge.com/
)
external_api=$(
  curl --silent --show-error --output /dev/null \
    --write-out '%{http_code}' https://api.aviation-lounge.com/health
)
external_electron_feed=$(
  curl --silent --show-error --output /dev/null \
    --write-out '%{http_code}' \
    https://downloads-test.aviation-lounge.com/avlpilot/latest.yml
)
external_velopack_feed=$(
  curl --silent --show-error --output /dev/null \
    --write-out '%{http_code}' \
    https://downloads-test.aviation-lounge.com/avlpilot/velopack/releases.win.json
)

grep -q 'Scheduled maintenance' "$temporary_directory/maintenance.html"
[[ "$external_main" == "503" ]]
[[ "$external_api" == "503" ]]
[[ "$external_electron_feed" == "200" ]]
[[ "$external_velopack_feed" == "200" ]]
systemctl is-enabled --quiet avl-operations-maintenance.timer
systemctl is-active --quiet avl-operations-maintenance.timer
printf 'external_main=%s external_api=%s electron_feed=%s velopack_feed=%s\n' \
  "$external_main" "$external_api" \
  "$external_electron_feed" "$external_velopack_feed"
