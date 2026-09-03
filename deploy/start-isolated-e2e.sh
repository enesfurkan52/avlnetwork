#!/usr/bin/env bash
set -euo pipefail
umask 077

release_dir=${1:-}
backup_path=${2:-}
project_name=avl-professional-e2e
smoke_secret_dir=/tmp/avl-professional-e2e-secrets

case "$release_dir" in
  /home/ubuntu/avl-network-releases/*) ;;
  *)
    echo "Usage: $0 /home/ubuntu/avl-network-releases/<release> /home/ubuntu/avl-network-backups/go-live-<UTC>/postgres.dump" >&2
    exit 1
    ;;
esac
case "$backup_path" in
  /home/ubuntu/avl-network-backups/go-live-*/postgres.dump) ;;
  *)
    echo "Refusing unexpected backup path: $backup_path" >&2
    exit 1
    ;;
esac
[[ -f "$release_dir/docker-compose.e2e.yml" ]]
[[ -f "$backup_path" ]]

if sudo docker ps --all --format '{{.Label "com.docker.compose.project"}}' |
  grep -Fxq "$project_name"; then
  echo "Refusing to reuse an existing E2E project." >&2
  exit 1
fi
if sudo ss --tcp --listening --numeric |
  awk '{print $4}' | grep -Eq '(^|:)43100$'; then
  echo "Refusing to reuse the E2E loopback port." >&2
  exit 1
fi
if [[ -e "$smoke_secret_dir" ]]; then
  echo "Refusing to reuse the E2E secret directory." >&2
  exit 1
fi

install -d -m 0700 "$smoke_secret_dir"
openssl rand -hex -out "$smoke_secret_dir/object_storage_access_key_id" 16
openssl rand -hex -out "$smoke_secret_dir/object_storage_secret_access_key" 32
chmod 0600 "$smoke_secret_dir"/*
export AVL_SMOKE_SECRETS_DIR="$smoke_secret_dir"

compose=(
  sudo --preserve-env=AVL_SMOKE_SECRETS_DIR docker compose
  --project-name "$project_name"
  --env-file /home/ubuntu/avl-network/.env.production
  --file "$release_dir/docker-compose.prod.yml"
  --file "$release_dir/docker-compose.smoke.yml"
  --file "$release_dir/docker-compose.e2e.yml"
)

cleanup_failed_start() {
  status=$?
  if [[ "$status" -ne 0 ]]; then
    "${compose[@]}" logs --no-color --tail 120 app realtime || true
    "${compose[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true
    rm -f "$smoke_secret_dir"/*
    rmdir "$smoke_secret_dir" >/dev/null 2>&1 || true
  fi
  return "$status"
}
trap cleanup_failed_start EXIT

"${compose[@]}" up --detach postgres redis
for service in postgres redis; do
  container=$("${compose[@]}" ps --quiet "$service")
  for attempt in $(seq 1 60); do
    health=$(sudo docker inspect --format '{{.State.Health.Status}}' "$container")
    [[ "$health" == "healthy" ]] && break
    sleep 2
    [[ "$attempt" -lt 60 ]]
  done
done

"${compose[@]}" exec -T postgres sh -ec \
  'pg_restore --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --no-owner --no-privileges' \
  <"$backup_path"
"${compose[@]}" --profile tools run --rm migration \
  ./node_modules/.bin/prisma migrate deploy
"${compose[@]}" --profile tools run --rm \
  --env NODE_ENV=development \
  --env SEED_DEVELOPMENT_ACCOUNT=true \
  --env DEV_SEED_PASSWORD=E2E-Only-Flightdeck-2026! \
  migration ./node_modules/.bin/tsx prisma/seed.ts

"${compose[@]}" up --detach app realtime
for service in app realtime; do
  container=$("${compose[@]}" ps --quiet "$service")
  for attempt in $(seq 1 90); do
    health=$(sudo docker inspect --format '{{.State.Health.Status}}' "$container")
    [[ "$health" == "healthy" ]] && break
    sleep 2
    [[ "$attempt" -lt 90 ]]
  done
done

curl --silent --show-error --fail --max-time 10 \
  http://127.0.0.1:43100/ >/dev/null

trap - EXIT
printf 'isolated_e2e=ready project=%s url=http://127.0.0.1:43100\n' \
  "$project_name"
