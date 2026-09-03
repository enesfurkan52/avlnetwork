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
compose=(
  sudo docker compose
  --env-file .env.production
  -f docker-compose.prod.yml
)

"${compose[@]}" up -d --no-deps --force-recreate app

app_health=
for _ in $(seq 1 24); do
  app_health=$(
    sudo docker inspect \
      --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
      avl-network-prod-app-1 2>/dev/null || true
  )
  printf 'app_health=%s\n' "$app_health"
  [[ "$app_health" == "healthy" ]] && break
  sleep 3
done

if [[ "$app_health" != "healthy" ]]; then
  sudo docker logs --tail 200 avl-network-prod-app-1 >&2 || true
  exit 1
fi

"${compose[@]}" ps --format 'table {{.Service}}\t{{.Image}}\t{{.Status}}'
