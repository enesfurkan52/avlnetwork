#!/usr/bin/env bash
set -euo pipefail
umask 077

version=${1:?Usage: build-deploy-realtime-on-server.sh <version> <staging-directory>}
staging_dir=${2:?Usage: build-deploy-realtime-on-server.sh <version> <staging-directory>}
project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}
image_name="avl-network-realtime:$version"

[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ "$project_dir" == "/home/ubuntu/avl-network" ]]
[[ "$staging_dir" == "/tmp/avlpilot-realtime-$version" ]]

for relative in \
  src/realtime/auth-session-type.ts \
  src/realtime/delivery-cursor.ts \
  src/realtime/protocol.ts \
  src/realtime/runtime.ts \
  src/realtime/network-state.ts \
  src/realtime/config.ts \
  docker-compose.prod.yml; do
  [[ -f "$staging_dir/$relative" ]] || {
    echo "Missing staged source: $relative" >&2
    exit 1
  }
done

timestamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="/home/ubuntu/avl-network-backups/realtime-$version-$timestamp"
mkdir -m 0700 "$backup_dir"
tar -czf "$backup_dir/source-and-compose.tar.gz" \
  -C "$project_dir" src/realtime docker-compose.prod.yml
old_image=$(sudo docker inspect --format '{{.Config.Image}}' avl-network-prod-realtime-1)

deployed=false
rollback() {
  status=$?
  echo "Realtime deployment failed; restoring $old_image." >&2
  tar -xzf "$backup_dir/source-and-compose.tar.gz" -C "$project_dir"
  if [[ "$deployed" == "true" ]]; then
    (
      cd "$project_dir"
      sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
        up -d --no-deps --force-recreate realtime
    ) || true
  fi
  exit "$status"
}
trap rollback ERR

install -m 0644 "$staging_dir/src/realtime/auth-session-type.ts" \
  "$project_dir/src/realtime/auth-session-type.ts"
install -m 0644 "$staging_dir/src/realtime/delivery-cursor.ts" \
  "$project_dir/src/realtime/delivery-cursor.ts"
install -m 0644 "$staging_dir/src/realtime/protocol.ts" \
  "$project_dir/src/realtime/protocol.ts"
install -m 0644 "$staging_dir/src/realtime/runtime.ts" \
  "$project_dir/src/realtime/runtime.ts"
install -m 0644 "$staging_dir/src/realtime/network-state.ts" \
  "$project_dir/src/realtime/network-state.ts"
install -m 0644 "$staging_dir/src/realtime/config.ts" \
  "$project_dir/src/realtime/config.ts"
install -m 0644 "$staging_dir/docker-compose.prod.yml" \
  "$project_dir/docker-compose.prod.yml"

grep -q "image: $image_name" "$project_dir/docker-compose.prod.yml"
cd "$project_dir"

# The dependency and production-prune layers remain cached. Building only the
# realtime target avoids the memory-heavy Next.js application build.
sudo docker build --target realtime --tag "$image_name" .
sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
  config --quiet
sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
  up -d --no-deps --force-recreate realtime
deployed=true

health=
for _ in $(seq 1 30); do
  health=$(sudo docker inspect \
    --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
    avl-network-prod-realtime-1 2>/dev/null || true)
  printf 'realtime_health=%s\n' "$health"
  [[ "$health" == "healthy" ]] && break
  sleep 2
done
[[ "$health" == "healthy" ]]

actual_image=$(sudo docker inspect --format '{{.Config.Image}}' \
  avl-network-prod-realtime-1)
[[ "$actual_image" == "$image_name" ]]
robots_status=$(
  curl --silent --show-error --output /dev/null \
    --write-out '%{http_code}' https://aviation-lounge.com/robots.txt
)
api_status=$(
  curl --silent --show-error --output /dev/null \
    --write-out '%{http_code}' \
    https://api.aviation-lounge.com/api/v1/statistics/network
)
[[ "$robots_status" == "200" ]]
[[ "$api_status" == "200" ]]
curl --silent --show-error --fail \
  https://downloads-test.aviation-lounge.com/avlpilot/latest.yml >/dev/null

trap - ERR
printf 'REALTIME_DEPLOY_OK image=%s backup=%s visibility=live\n' \
  "$actual_image" "$backup_dir"
