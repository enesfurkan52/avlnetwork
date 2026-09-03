#!/usr/bin/env bash
set -euo pipefail

backup=${1:-}
case "$backup" in
  /home/ubuntu/avl-network-backups/go-live-*) ;;
  *)
    echo "Usage: $0 /home/ubuntu/avl-network-backups/go-live-<UTC>" >&2
    exit 1
    ;;
esac
for file in postgres.dump redis.rdb object-storage-inventory.json SHA256SUMS; do
  [[ -f "$backup/$file" ]] || {
    echo "Backup is missing $file" >&2
    exit 1
  }
done
(cd "$backup" && sha256sum --check SHA256SUMS >/dev/null)
jq --exit-status '
  (.bucket | type == "string") and
  (.objects | type == "array") and
  (.objectVersionCount == (.objects | length))
' "$backup/object-storage-inventory.json" >/dev/null

suffix=$(date -u +%H%M%S)
pg_name="avl-restore-proof-pg-$suffix"
redis_name="avl-restore-proof-redis-$suffix"
for name in "$pg_name" "$redis_name"; do
  if sudo docker container inspect "$name" >/dev/null 2>&1; then
    echo "Refusing existing restore container: $name" >&2
    exit 1
  fi
done
cleanup() {
  sudo docker rm -f "$pg_name" "$redis_name" >/dev/null 2>&1 || true
}
trap cleanup EXIT

password=$(openssl rand -hex 24)
sudo docker run -d --name "$pg_name" \
  -e POSTGRES_USER=restore \
  -e POSTGRES_PASSWORD="$password" \
  -e POSTGRES_DB=restore \
  postgres:18.4-alpine@sha256:9a8afca54e7861fd90fab5fdf4c42477a6b1cb7d293595148e674e0a3181de15 >/dev/null
for attempt in $(seq 1 30); do
  if sudo docker exec "$pg_name" pg_isready -U restore -d restore >/dev/null 2>&1; then
    break
  fi
  sleep 1
  [[ "$attempt" -lt 30 ]] || exit 1
done
sudo docker exec -i "$pg_name" \
  pg_restore --username restore --dbname restore \
  --no-owner --no-privileges --exit-on-error <"$backup/postgres.dump"

prod_user=$(sudo docker exec avl-network-prod-postgres-1 printenv POSTGRES_USER)
prod_db=$(sudo docker exec avl-network-prod-postgres-1 printenv POSTGRES_DB)
query_users='SELECT COUNT(*) FROM "User";'
query_plans='SELECT COUNT(*) FROM "FlightPlan";'
prod_users=$(sudo docker exec avl-network-prod-postgres-1 \
  psql -U "$prod_user" -d "$prod_db" -Atc "$query_users")
restored_users=$(sudo docker exec "$pg_name" \
  psql -U restore -d restore -Atc "$query_users")
prod_plans=$(sudo docker exec avl-network-prod-postgres-1 \
  psql -U "$prod_user" -d "$prod_db" -Atc "$query_plans")
restored_plans=$(sudo docker exec "$pg_name" \
  psql -U restore -d restore -Atc "$query_plans")
[[ "$prod_users" == "$restored_users" ]]
[[ "$prod_plans" == "$restored_plans" ]]

sudo docker create --name "$redis_name" \
  redis:8.8.0-alpine@sha256:9d317178eceac8454a2284a9e6df2466b93c745529947f0cd42a0fa9609d7005 \
  >/dev/null
sudo docker cp "$backup/redis.rdb" "$redis_name:/data/dump.rdb" >/dev/null
sudo docker start "$redis_name" >/dev/null
for attempt in $(seq 1 30); do
  if sudo docker exec "$redis_name" redis-cli ping 2>/dev/null | grep -q PONG; then
    break
  fi
  sleep 1
  [[ "$attempt" -lt 30 ]] || exit 1
done
sudo docker exec "$redis_name" redis-check-rdb /data/dump.rdb >/dev/null
prod_redis=$(sudo docker exec avl-network-prod-redis-1 sh -ec '
  REDISCLI_AUTH=$(tr -d "\r\n" </run/secrets/redis_password)
  export REDISCLI_AUTH
  redis-cli DBSIZE
')
restored_redis=$(sudo docker exec "$redis_name" redis-cli DBSIZE)
[[ "$restored_redis" =~ ^[0-9]+$ ]]

printf 'restore_verified postgres_users=%s flight_plans=%s redis_backup_keys=%s redis_live_keys=%s\n' \
  "$restored_users" "$restored_plans" "$restored_redis" "$prod_redis"
