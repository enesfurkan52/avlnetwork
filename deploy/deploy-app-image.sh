#!/usr/bin/env bash
set -euo pipefail
umask 077

version=${1:?Usage: deploy-app-image.sh <version> <staging-directory> <archive-sha256>}
staging_dir=${2:?Usage: deploy-app-image.sh <version> <staging-directory> <archive-sha256>}
expected_sha256=${3:?Usage: deploy-app-image.sh <version> <staging-directory> <archive-sha256>}
project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}

[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || {
  echo "Invalid app image version: $version" >&2
  exit 1
}
case "$project_dir" in
  /home/ubuntu/avl-network) ;;
  *)
    echo "Refusing unexpected project directory: $project_dir" >&2
    exit 1
    ;;
esac
case "$staging_dir" in
  /tmp/avlpilot-*-app-"$version") ;;
  *)
    echo "Refusing unexpected staging directory: $staging_dir" >&2
    exit 1
    ;;
esac

source_archive="$staging_dir/avl-network-app-source-$version.tar.gz"
image_name="avl-network-app:$version"
[[ -f "$source_archive" ]] || {
  echo "Missing deployment artifact: $source_archive" >&2
  exit 1
}
actual_sha256=$(sha256sum "$source_archive" | awk '{print $1}')
[[ "$actual_sha256" == "$expected_sha256" ]] || {
  echo "App source archive checksum mismatch." >&2
  exit 1
}

build_dir="$staging_dir/source"
mkdir -m 0700 "$build_dir"
tar -xzf "$source_archive" -C "$build_dir"
grep -q "image: $image_name" "$build_dir/docker-compose.prod.yml"
cp "$project_dir/.env.production" "$build_dir/.env.production"
chmod 0600 "$build_dir/.env.production"

printf 'Building %s in the isolated staging directory.\n' "$image_name"
(
  cd "$build_dir"
  sudo docker compose \
    --env-file .env.production \
    -f docker-compose.prod.yml \
    build app
)
sudo docker image inspect "$image_name" >/dev/null

timestamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="/home/ubuntu/avl-network-backups/app-$version-$timestamp"
mkdir -m 0700 "$backup_dir"
tar -czf "$backup_dir/source-and-compose.tar.gz" \
  -C "$project_dir" \
  Dockerfile docker package.json package-lock.json public src \
  docker-compose.prod.yml

old_image=$(
  sudo docker inspect \
    --format '{{.Config.Image}}' \
    avl-network-prod-app-1
)
cp "$project_dir/docker-compose.prod.yml" "$backup_dir/docker-compose.prod.yml"

deployed=false
rollback() {
  status=$?
  if [[ "$deployed" == "true" ]]; then
    echo "App verification failed; restoring $old_image." >&2
    cp "$backup_dir/docker-compose.prod.yml" "$project_dir/docker-compose.prod.yml"
    (
      cd "$project_dir"
      sudo docker compose \
        --env-file .env.production \
        -f docker-compose.prod.yml \
        up -d --no-deps --force-recreate app
    ) || true
  fi
  exit "$status"
}
trap rollback ERR

tar -xzf "$source_archive" -C "$project_dir"
cd "$project_dir"
chmod 0644 Caddyfile Caddyfile.maintenance docker-compose.prod.yml docker-compose.maintenance.yml
chmod 0700 deploy/*.sh
sudo docker compose \
  --env-file .env.production \
  -f docker-compose.prod.yml \
  config --quiet
sudo docker compose \
  --env-file .env.production \
  -f docker-compose.prod.yml \
  up -d --no-deps --force-recreate app
deployed=true

health=
for _ in $(seq 1 30); do
  health=$(
    sudo docker inspect \
      --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
      avl-network-prod-app-1 2>/dev/null || true
  )
  printf 'app_health=%s\n' "$health"
  [[ "$health" == "healthy" ]] && break
  sleep 3
done
[[ "$health" == "healthy" ]]

actual_image=$(
  sudo docker inspect \
    --format '{{.Config.Image}}' \
    avl-network-prod-app-1
)
[[ "$actual_image" == "$image_name" ]]
main_status=$(
  curl --silent --show-error --output /dev/null \
    --write-out '%{http_code}' https://aviation-lounge.com/
)
api_status=$(
  curl --silent --show-error --output /dev/null \
    --write-out '%{http_code}' https://api.aviation-lounge.com/health
)
[[ "$main_status" == "503" ]]
[[ "$api_status" == "503" ]]
curl --silent --show-error --fail https://downloads-test.aviation-lounge.com/avlpilot/latest.yml >/dev/null

trap - ERR
printf 'APP_DEPLOY_OK image=%s backup=%s visibility=maintenance\n' \
  "$actual_image" "$backup_dir"
