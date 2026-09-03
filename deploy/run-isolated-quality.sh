#!/usr/bin/env bash
set -euo pipefail
umask 077

release_dir=${1:-}
quality_image=${2:-avl-network-quality:1.8.0}

case "$release_dir" in
  /home/ubuntu/avl-network-releases/*) ;;
  *)
    echo "Usage: $0 /home/ubuntu/avl-network-releases/<release> [quality-image]" >&2
    exit 1
    ;;
esac
[[ -f "$release_dir/package-lock.json" ]]
[[ "$quality_image" =~ ^avl-network-quality:[A-Za-z0-9._-]+$ ]]

suffix=$(date -u +%H%M%S)
network="avl-quality-$suffix"
postgres="avl-quality-postgres-$suffix"
redis="avl-quality-redis-$suffix"
password=$(openssl rand -hex 24)
database_url="postgresql://quality:$password@$postgres:5432/avl_network_test"

cleanup() {
  status=$?
  sudo docker rm -f "$postgres" "$redis" >/dev/null 2>&1 || true
  sudo docker network rm "$network" >/dev/null 2>&1 || true
  return "$status"
}
trap cleanup EXIT

sudo docker network create --internal "$network" >/dev/null
sudo docker run --detach --name "$postgres" --network "$network" \
  --memory 512m --pids-limit 192 \
  --security-opt no-new-privileges:true \
  --env POSTGRES_USER=quality \
  --env POSTGRES_PASSWORD="$password" \
  --env POSTGRES_DB=avl_network_test \
  postgis/postgis:18-3.6-alpine@sha256:1c5a914ccde808bd9367ffe9413ba80c982a92a91e3f4fbaa9b916273d734ee9 \
  >/dev/null
sudo docker run --detach --name "$redis" --network "$network" \
  --memory 128m --pids-limit 96 \
  --security-opt no-new-privileges:true \
  redis:8.8.0-alpine@sha256:9d317178eceac8454a2284a9e6df2466b93c745529947f0cd42a0fa9609d7005 \
  redis-server --save "" --appendonly no \
  >/dev/null

for attempt in $(seq 1 60); do
  postgres_ready=false
  redis_ready=false
  # TCP readiness avoids accepting the entrypoint's temporary Unix-socket-only
  # server while PostGIS initialization is still running.
  sudo docker exec "$postgres" pg_isready -h 127.0.0.1 -U quality -d avl_network_test \
    >/dev/null 2>&1 && postgres_ready=true
  sudo docker exec "$redis" redis-cli ping 2>/dev/null |
    grep -q PONG && redis_ready=true
  if [[ "$postgres_ready" == true && "$redis_ready" == true ]]; then
    break
  fi
  sleep 1
  [[ "$attempt" -lt 60 ]] || {
    echo "Isolated quality dependencies did not become ready." >&2
    exit 1
  }
done

run_quality() {
  sudo docker run --rm --network "$network" \
    --memory 2560m --pids-limit 512 \
    --security-opt no-new-privileges:true \
    --env CI=1 \
    --env NODE_OPTIONS=--max-old-space-size=2048 \
    --env DATABASE_URL="$database_url" \
    --env REDIS_URL="redis://$redis:6379" \
    --env MAIL_TRANSPORT=development \
    "$quality_image" "$@"
}

run_integration() {
  sudo docker run --rm --network "$network" \
    --memory 2560m --pids-limit 512 \
    --security-opt no-new-privileges:true \
    --env CI=1 \
    --env NODE_OPTIONS=--max-old-space-size=2048 \
    --env DATABASE_URL="$database_url" \
    --env TEST_DATABASE_URL="$database_url" \
    --env REDIS_URL="redis://$redis:6379" \
    --env MAIL_TRANSPORT=development \
    "$quality_image" "$@"
}

run_quality ./node_modules/.bin/prisma migrate deploy
run_quality npm run i18n:check
run_quality npm run format:check
run_quality npm run lint
run_quality npm run typecheck
run_quality npm test -- --maxWorkers=2
run_integration npm run test:integration

migration_count=$(
  sudo docker exec "$postgres" psql -U quality -d avl_network_test -Atc \
    'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL;'
)
[[ "$migration_count" =~ ^[0-9]+$ ]]
[[ "$migration_count" -ge 11 ]]

printf 'isolated_quality=passed migrations=%s image=%s\n' \
  "$migration_count" "$quality_image"
