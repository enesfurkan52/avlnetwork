#!/usr/bin/env bash
set -euo pipefail
umask 077

version=${1:?Usage: deploy-staged-app-release.sh <version> <release-directory>}
release_dir=${2:?Usage: deploy-staged-app-release.sh <version> <release-directory>}
project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}

[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || {
  echo "Invalid release version: $version" >&2
  exit 1
}
[[ "$project_dir" == "/home/ubuntu/avl-network" ]] || {
  echo "Refusing unexpected project directory: $project_dir" >&2
  exit 1
}
[[ "$release_dir" == "/home/ubuntu/avl-network-releases/avlpilot-linux-release-$version" ]] || {
  echo "Refusing unexpected release directory: $release_dir" >&2
  exit 1
}
[[ -f "$release_dir/package-lock.json" ]]
[[ -f "$release_dir/prisma/schema.prisma" ]]
[[ ! -e "$release_dir/.env.production" ]]

app_image="avl-network-app:$version"
migration_image="avl-network-migration:$version"
realtime_image="avl-network-realtime:1.4.18"
sudo docker image inspect "$app_image" >/dev/null
sudo docker image inspect "$migration_image" >/dev/null
sudo docker image inspect "$realtime_image" >/dev/null
grep -q "image: $app_image" "$release_dir/docker-compose.prod.yml"
grep -q "image: $migration_image" "$release_dir/docker-compose.prod.yml"
grep -q "image: $realtime_image" "$release_dir/docker-compose.prod.yml"

cd "$project_dir"
backup_output=$(./deploy/backup-production-state.sh)
printf '%s\n' "$backup_output"
backup_dir=$(sed -n 's/^backup=//p' <<<"$backup_output" | head -n 1)
[[ "$backup_dir" == /home/ubuntu/avl-network-backups/go-live-* ]]

sudo tar -czf "$backup_dir/source.tar.gz" \
  --exclude='./.env.production' \
  --exclude='./.git' \
  --exclude='./.next' \
  --exclude='./node_modules' \
  -C "$project_dir" .
sudo chown "$(id -u):$(id -g)" "$backup_dir/source.tar.gz"
chmod 0600 "$backup_dir/source.tar.gz"
sha256sum "$backup_dir/source.tar.gz" >>"$backup_dir/SHA256SUMS"

compose=(
  sudo docker compose
  --env-file "$project_dir/.env.production"
  --file "$project_dir/docker-compose.prod.yml"
)

failed=true
rollback_source() {
  status=$?
  if [[ "$failed" == true ]]; then
    echo "Release failed; restoring source and previous app. Maintenance remains enabled." >&2
    sudo tar -xzf "$backup_dir/source.tar.gz" -C "$project_dir" || true
    (
      cd "$project_dir"
      sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
        up -d --no-deps --force-recreate app realtime
    ) || true
  fi
  exit "$status"
}
trap rollback_source ERR

# Stop exposing mutable application state before source or schema changes.
"${compose[@]}" -f docker-compose.maintenance.yml up \
  -d --no-deps --force-recreate caddy
./deploy/verify-behind-maintenance.sh

# Keep host-specific routing and secrets; deploy the immutable application tree.
tar \
  --exclude='./.env.production' \
  --exclude='./Caddyfile' \
  --exclude='./Caddyfile.maintenance' \
  --exclude='./docker-compose.maintenance.yml' \
  --exclude='./.git' \
  --exclude='./.next' \
  --exclude='./node_modules' \
  -C "$release_dir" -cf - . |
  sudo tar -C "$project_dir" -xf -
sudo chown -R "$(id -u):$(id -g)" "$project_dir"
chmod 0600 "$project_dir/.env.production"
chmod 0644 "$project_dir/Caddyfile" "$project_dir/Caddyfile.maintenance" \
  "$project_dir/docker-compose.prod.yml" \
  "$project_dir/docker-compose.maintenance.yml"
chmod 0700 "$project_dir"/deploy/*.sh

cd "$project_dir"
compose=(
  sudo docker compose
  --env-file .env.production
  --file docker-compose.prod.yml
)
"${compose[@]}" config --quiet
./deploy/preflight-production.sh
./deploy/verify-supply-chain.sh

"${compose[@]}" --profile tools run --rm \
  --volume "$project_dir/deploy/verify-object-storage.mjs:/app/verify-object-storage.mjs:ro" \
  migration node /app/verify-object-storage.mjs
"${compose[@]}" --profile tools run --rm migration \
  ./node_modules/.bin/prisma migrate deploy

"${compose[@]}" up -d --no-deps --force-recreate app realtime
for service in app realtime; do
  health=
  for _ in $(seq 1 30); do
    health=$(sudo docker inspect \
      --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
      "avl-network-prod-$service-1" 2>/dev/null || true)
    printf '%s_health=%s\n' "$service" "$health"
    [[ "$health" == healthy ]] && break
    sleep 3
  done
  [[ "$health" == healthy ]]
done
[[ "$(sudo docker inspect --format '{{.Config.Image}}' avl-network-prod-app-1)" == "$app_image" ]]
[[ "$(sudo docker inspect --format '{{.Config.Image}}' avl-network-prod-realtime-1)" == "$realtime_image" ]]

source_digest=$(
  find "$release_dir" -type f \
    -not -path '*/node_modules/*' \
    -not -path '*/.next/*' \
    -print0 |
    sort -z |
    xargs -0 sha256sum |
    sha256sum |
    awk '{print $1}'
)
migration_checksum=$(
  find prisma/migrations -type f -name migration.sql -print0 |
    sort -z |
    xargs -0 sha256sum |
    sha256sum |
    awk '{print $1}'
)
for deployment in "app:$app_image" "realtime:$realtime_image"; do
  service=${deployment%%:*}
  image=${deployment#*:}
  "${compose[@]}" --profile tools run --rm migration \
    node --import tsx scripts/record-deployment.ts \
    "$service" "$image" "$source_digest" "$migration_checksum" HEALTHY
done

./deploy/verify-behind-maintenance.sh
./deploy/activate-production.sh

failed=false
trap - ERR
printf 'STAGED_APP_RELEASE_OK version=%s image=%s backup=%s source=%s\n' \
  "$version" "$app_image" "$backup_dir" "$source_digest"
