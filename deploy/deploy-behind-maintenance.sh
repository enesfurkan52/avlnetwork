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

./deploy/preflight-production.sh
./deploy/verify-supply-chain.sh

commit_sha=${AVL_COMMIT_SHA:-}
if [[ -z "$commit_sha" ]] && git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  commit_sha=$(git rev-parse HEAD)
fi
if [[ ! "$commit_sha" =~ ^[0-9a-fA-F]{7,64}$ ]]; then
  echo "AVL_COMMIT_SHA or a valid Git checkout is required." >&2
  exit 1
fi
migration_checksum=$(
  find prisma/migrations -type f -name migration.sql -print0 |
    sort -z |
    xargs -0 sha256sum |
    sha256sum |
    awk '{print $1}'
)

compose=(
  sudo docker compose
  --env-file .env.production
  -f docker-compose.prod.yml
)

"${compose[@]}" --profile tools run --rm \
  --volume "$project_dir/deploy/verify-object-storage.mjs:/app/verify-object-storage.mjs:ro" \
  migration node /app/verify-object-storage.mjs

"${compose[@]}" --profile tools run --rm migration \
  ./node_modules/.bin/prisma migrate deploy

"${compose[@]}" -f docker-compose.maintenance.yml up \
  -d --no-deps --force-recreate app realtime

for service in app realtime; do
  container="avl-network-prod-${service}-1"
  health=
  for _ in $(seq 1 24); do
    health=$(
      sudo docker inspect \
        --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
        "$container" 2>/dev/null || true
    )
    printf '%s_health=%s\n' "$service" "$health"
    [[ "$health" == "healthy" ]] && break
    sleep 5
  done

  if [[ "$health" != "healthy" ]]; then
    sudo docker logs --tail 200 "$container" >&2 || true
    exit 1
  fi
done

app_image=$(
  sudo docker inspect \
    --format '{{.Config.Image}}' \
    avl-network-prod-app-1
)
realtime_image=$(
  sudo docker inspect \
    --format '{{.Config.Image}}' \
    avl-network-prod-realtime-1
)
for deployment in "app:$app_image" "realtime:$realtime_image"; do
  service=${deployment%%:*}
  image=${deployment#*:}
  "${compose[@]}" --profile tools run --rm migration \
    node --import tsx scripts/record-deployment.ts \
    "$service" "$image" "$commit_sha" "$migration_checksum" HEALTHY
done

sudo install -m 0644 \
  deploy/operations/avl-operations-maintenance.service \
  /etc/systemd/system/avl-operations-maintenance.service
sudo install -m 0644 \
  deploy/operations/avl-operations-maintenance.timer \
  /etc/systemd/system/avl-operations-maintenance.timer
sudo systemctl daemon-reload
sudo systemctl enable --now avl-operations-maintenance.timer

"${compose[@]}" -f docker-compose.maintenance.yml ps
for service in app realtime; do
  container="avl-network-prod-${service}-1"
  sudo docker inspect "$container" \
    --format "$service"'_image={{.Image}} started={{.State.StartedAt}}'
done
printf 'commit_sha=%s migration_checksum=%s visibility=maintenance\n' \
  "$commit_sha" "$migration_checksum"
