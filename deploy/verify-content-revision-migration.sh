#!/usr/bin/env bash
set -euo pipefail

backup_path=${1:-/home/ubuntu/avl-network-backups/admin-localization-20260725T133443Z/postgres.dump}
migration_image=${2:-avl-network-migration:1.3.0}
network_name=avl-content-revision-test-net
postgres_name=avl-content-revision-test-postgres

case "$backup_path" in
  /home/ubuntu/avl-network-backups/*/postgres.dump) ;;
  *)
    echo "Refusing unexpected backup path: $backup_path" >&2
    exit 1
    ;;
esac

if [[ ! -f "$backup_path" ]]; then
  echo "Backup does not exist: $backup_path" >&2
  exit 1
fi

if sudo docker container inspect "$postgres_name" >/dev/null 2>&1; then
  echo "Refusing to reuse existing container: $postgres_name" >&2
  exit 1
fi
if sudo docker network inspect "$network_name" >/dev/null 2>&1; then
  echo "Refusing to reuse existing network: $network_name" >&2
  exit 1
fi

cleanup() {
  sudo docker rm -f "$postgres_name" >/dev/null 2>&1 || true
  sudo docker network rm "$network_name" >/dev/null 2>&1 || true
}
trap cleanup EXIT

sudo docker network create "$network_name" >/dev/null
sudo docker run --detach \
  --name "$postgres_name" \
  --network "$network_name" \
  --network-alias postgres \
  --env POSTGRES_USER=test \
  --env POSTGRES_PASSWORD=test \
  --env POSTGRES_DB=avl_network_test \
  postgres:18.4-alpine >/dev/null

for _ in $(seq 1 30); do
  if sudo docker exec "$postgres_name" pg_isready \
    --username test --dbname avl_network_test >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
sudo docker exec "$postgres_name" pg_isready \
  --username test --dbname avl_network_test >/dev/null

sudo docker exec -i "$postgres_name" pg_restore \
  --username test \
  --dbname avl_network_test \
  --no-owner \
  --no-privileges <"$backup_path"

sudo docker run --rm \
  --network "$network_name" \
  --env 'DATABASE_URL=postgresql://test:test@postgres:5432/avl_network_test?schema=public' \
  --entrypoint ./node_modules/.bin/prisma \
  "$migration_image" migrate deploy

sudo docker exec -i "$postgres_name" psql \
  --username test \
  --dbname avl_network_test \
  --set ON_ERROR_STOP=1 \
  --tuples-only <<'SQL'
SELECT 'revision_table=' || to_regclass('"ContentRevision"');
SELECT 'revision_migration=' || count(*)
FROM _prisma_migrations
WHERE migration_name = '20260725143200_content_revision_history'
  AND finished_at IS NOT NULL;
SELECT 'super_admins=' || count(*)
FROM "User"
WHERE role = 'SUPER_ADMIN';
SELECT 'pilot_ids_mutated=' || count(*)
FROM "PilotProfile"
WHERE "pilotNumber" < 1000;
SELECT 'release_policy=' || "minimumVersion" || '/' || "latestVersion"
FROM "ClientPolicy"
LIMIT 1;
SQL

echo "isolated_revision_migration=passed"
