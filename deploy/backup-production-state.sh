#!/usr/bin/env bash
set -euo pipefail
umask 077

project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}
backup_root=${AVL_BACKUP_ROOT:-/home/ubuntu/avl-network-backups}
secrets_dir=${AVL_SECRETS_DIR:-/etc/avl-network/secrets}

if [[ "$project_dir" != "/home/ubuntu/avl-network" ]]; then
  echo "Refusing unexpected project directory: $project_dir" >&2
  exit 1
fi
if [[ "$backup_root" != "/home/ubuntu/avl-network-backups" ]]; then
  echo "Refusing unexpected backup directory: $backup_root" >&2
  exit 1
fi
if [[ "$secrets_dir" != "/etc/avl-network/secrets" ]]; then
  echo "Refusing unexpected secrets directory: $secrets_dir" >&2
  exit 1
fi

install -d -m 0700 "$backup_root"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="$backup_root/go-live-$stamp"
install -d -m 0700 "$backup_dir"

cleanup_failed_backup() {
  status=$?
  if [[ "$status" -ne 0 ]]; then
    find "$backup_dir" -maxdepth 1 -type f -delete 2>/dev/null || true
    rmdir "$backup_dir" 2>/dev/null || true
  fi
  return "$status"
}
trap cleanup_failed_backup EXIT

sudo docker exec avl-network-prod-postgres-1 sh -ec \
  'pg_dump --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    --format=custom --no-owner --no-privileges' \
  >"$backup_dir/postgres.dump"

sudo docker exec avl-network-prod-redis-1 sh -ec '
  REDISCLI_AUTH=$(tr -d "\r\n" </run/secrets/redis_password)
  export REDISCLI_AUTH
  redis-cli SAVE >/dev/null
  redis-check-rdb /data/dump.rdb >/dev/null
'
sudo docker cp \
  avl-network-prod-redis-1:/data/dump.rdb \
  "$backup_dir/redis.rdb" >/dev/null
sudo chown "$(id -u):$(id -g)" "$backup_dir/redis.rdb"

sudo tar -czf "$backup_dir/config.tar.gz" \
  -C "$project_dir" \
  .env.production \
  Caddyfile \
  Caddyfile.maintenance \
  docker-compose.prod.yml \
  docker-compose.maintenance.yml \
  deploy \
  prisma
sudo chown "$(id -u):$(id -g)" "$backup_dir/config.tar.gz"
sudo tar -czf "$backup_dir/secrets.tar.gz" \
  -C "$secrets_dir" \
  .
sudo chown "$(id -u):$(id -g)" "$backup_dir/secrets.tar.gz"

compose=(
  sudo docker compose
  --env-file "$project_dir/.env.production"
  --file "$project_dir/docker-compose.prod.yml"
)
"${compose[@]}" --profile tools run --rm \
  --volume "$project_dir/deploy/inventory-object-storage.mjs:/app/inventory-object-storage.mjs:ro" \
  migration node /app/inventory-object-storage.mjs \
  >"$backup_dir/object-storage-inventory.json"

sudo docker exec -i avl-network-prod-postgres-1 \
  pg_restore --list \
  <"$backup_dir/postgres.dump" >/dev/null

{
  sudo docker inspect avl-network-prod-app-1 \
    --format 'app_image={{.Image}} config_image={{.Config.Image}}'
  sudo docker inspect avl-network-prod-realtime-1 \
    --format 'realtime_image={{.Image}} config_image={{.Config.Image}}'
} >"$backup_dir/deployment-state.txt"

chmod 0600 "$backup_dir"/*
sha256sum \
  "$backup_dir/postgres.dump" \
  "$backup_dir/redis.rdb" \
  "$backup_dir/config.tar.gz" \
  "$backup_dir/secrets.tar.gz" \
  "$backup_dir/object-storage-inventory.json" \
  >"$backup_dir/SHA256SUMS"
chmod 0600 "$backup_dir/SHA256SUMS"

trap - EXIT
printf 'backup=%s\n' "$backup_dir"
du -sh "$backup_dir"
cat "$backup_dir/SHA256SUMS"
