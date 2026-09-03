#!/usr/bin/env bash
set -euo pipefail
umask 077

version=${1:?Usage: build-deploy-app-on-server.sh <version> <staging-directory>}
staging_dir=${2:?Usage: build-deploy-app-on-server.sh <version> <staging-directory>}
project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}
app_image="avl-network-app:$version"
migration_image="avl-network-migration:$version"

[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ "$project_dir" == "/home/ubuntu/avl-network" ]]
[[ "$staging_dir" == "/tmp/avlpilot-app-$version" ]]

for relative in \
  src/features/downloads/downloads-page-v104.tsx \
  src/server/network.ts \
  scripts/set-client-policy.ts \
  Dockerfile \
  docker-compose.prod.yml \
  Caddyfile; do
  [[ -f "$staging_dir/$relative" ]] || {
    echo "Missing staged source: $relative" >&2
    exit 1
  }
done

timestamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="/home/ubuntu/avl-network-backups/app-$version-$timestamp"
mkdir -m 0700 "$backup_dir"
tar -czf "$backup_dir/source-and-compose.tar.gz" \
  -C "$project_dir" \
  src/features/downloads/downloads-page-v104.tsx \
  src/server/network.ts \
  scripts/set-client-policy.ts \
  Dockerfile \
  docker-compose.prod.yml Caddyfile
old_image=$(sudo docker inspect --format '{{.Config.Image}}' avl-network-prod-app-1)

deployed=false
rollback() {
  status=$?
  echo "App deployment failed; restoring $old_image." >&2
  tar -xzf "$backup_dir/source-and-compose.tar.gz" -C "$project_dir"
  if [[ "$deployed" == "true" ]]; then
    (
      cd "$project_dir"
      sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
        up -d --no-deps --force-recreate app
    ) || true
  fi
  exit "$status"
}
trap rollback ERR

install -m 0644 "$staging_dir/src/features/downloads/downloads-page-v104.tsx" \
  "$project_dir/src/features/downloads/downloads-page-v104.tsx"
install -m 0644 "$staging_dir/src/server/network.ts" \
  "$project_dir/src/server/network.ts"
install -m 0644 "$staging_dir/scripts/set-client-policy.ts" \
  "$project_dir/scripts/set-client-policy.ts"
install -m 0644 "$staging_dir/Dockerfile" "$project_dir/Dockerfile"
install -m 0644 "$staging_dir/docker-compose.prod.yml" \
  "$project_dir/docker-compose.prod.yml"
install -m 0644 "$staging_dir/Caddyfile" "$project_dir/Caddyfile"

grep -q "image: $app_image" "$project_dir/docker-compose.prod.yml"
grep -q "image: $migration_image" "$project_dir/docker-compose.prod.yml"
grep -q 'reverse_proxy app:3000' "$project_dir/Caddyfile"
cd "$project_dir"

sudo docker build --target app --tag "$app_image" .
sudo docker build --target migration --tag "$migration_image" .
sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
  config --quiet
sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
  up -d --no-deps --force-recreate app
deployed=true

health=
for _ in $(seq 1 30); do
  health=$(sudo docker inspect \
    --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
    avl-network-prod-app-1 2>/dev/null || true)
  printf 'app_health=%s\n' "$health"
  [[ "$health" == "healthy" ]] && break
  sleep 3
done
[[ "$health" == "healthy" ]]

actual_image=$(sudo docker inspect --format '{{.Config.Image}}' \
  avl-network-prod-app-1)
[[ "$actual_image" == "$app_image" ]]
main_status=$(curl --silent --show-error --output /dev/null \
  --write-out '%{http_code}' https://aviation-lounge.com/)
api_status=$(curl --silent --show-error --output /dev/null \
  --write-out '%{http_code}' https://api.aviation-lounge.com/health)
[[ "$main_status" == "503" ]]
[[ "$api_status" == "503" ]]
curl --silent --show-error --fail \
  https://downloads-test.aviation-lounge.com/avlxpilot/velopack/releases.win.json \
  >/dev/null

trap - ERR
printf 'APP_DEPLOY_OK image=%s migration=%s backup=%s visibility=maintenance\n' \
  "$actual_image" "$migration_image" "$backup_dir"
