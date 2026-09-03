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

sudo ./deploy/preflight-production.sh
./deploy/verify-behind-maintenance.sh

compose=(
  sudo docker compose
  --env-file .env.production
  -f docker-compose.prod.yml
)

"${compose[@]}" run --rm --no-deps caddy '
  export AVL_ORIGIN_VERIFY_SECRET="$(tr -d "\r\n" </run/secrets/cloudfront_origin_verify)"
  export AVL_ORIGIN_VERIFY_PREVIOUS_SECRET="$(tr -d "\r\n" </run/secrets/cloudfront_origin_verify_previous)"
  exec caddy validate --config /etc/caddy/Caddyfile
'

compose_config=$("${compose[@]}" config --format json)
for service in app realtime; do
  container="avl-network-prod-${service}-1"
  health=$(
    sudo docker inspect \
      --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
      "$container"
  )
  if [[ "$health" != "healthy" ]]; then
    echo "$service is not healthy: $health" >&2
    exit 1
  fi
  expected_image=$(
    python3 -c \
      'import json,sys; print(json.load(sys.stdin)["services"][sys.argv[1]]["image"])' \
      "$service" <<<"$compose_config"
  )
  actual_image=$(sudo docker inspect --format '{{.Config.Image}}' "$container")
  if [[ "$actual_image" != "$expected_image" ]]; then
    echo "$service image mismatch: expected $expected_image, running $actual_image" >&2
    exit 1
  fi
done

activated=false
restore_maintenance() {
  status=$?
  if [[ "$activated" == "true" ]]; then
    echo "Activation verification failed; restoring maintenance mode." >&2
    "${compose[@]}" -f docker-compose.maintenance.yml up \
      -d --no-deps --force-recreate caddy
  fi
  return "$status"
}
trap restore_maintenance ERR

"${compose[@]}" up -d --no-deps --force-recreate caddy
activated=true

caddy_health=
for _ in $(seq 1 20); do
  caddy_health=$(
    sudo docker inspect \
      --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
      avl-network-prod-caddy-1 2>/dev/null || true
  )
  printf 'caddy_health=%s\n' "$caddy_health"
  [[ "$caddy_health" == "healthy" ]] && break
  sleep 3
done

if [[ "$caddy_health" != "healthy" ]]; then
  sudo docker logs --tail 200 avl-network-prod-caddy-1 >&2 || true
  false
fi

main_status=$(
  curl --silent --show-error --output /dev/null \
    --write-out '%{http_code}' https://aviation-lounge.com/
)
api_status=$(
  curl --silent --show-error --output /dev/null \
    --write-out '%{http_code}' \
    https://api.aviation-lounge.com/api/v1/statistics/network
)
feed_status=$(
  curl --silent --show-error --output /dev/null \
    --write-out '%{http_code}' \
    https://downloads-test.aviation-lounge.com/avlpilot/latest.yml
)
if [[ "$main_status" != "200" || "$api_status" != "200" || "$feed_status" != "200" ]]; then
  echo "Activation smoke failed: main=$main_status api=$api_status feed=$feed_status" >&2
  false
fi

trap - ERR
activated=false
"${compose[@]}" ps --format 'table {{.Service}}\t{{.Image}}\t{{.Status}}'
printf 'external_main=%s external_api=%s update_feed=%s\n' \
  "$main_status" "$api_status" "$feed_status"
