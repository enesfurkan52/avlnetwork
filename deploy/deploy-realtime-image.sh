#!/usr/bin/env bash
set -euo pipefail
umask 077

version=${1:?Usage: deploy-realtime-image.sh <version> <staging-directory> <archive-sha256>}
staging_dir=${2:?Usage: deploy-realtime-image.sh <version> <staging-directory> <archive-sha256>}
expected_sha256=${3:?Usage: deploy-realtime-image.sh <version> <staging-directory> <archive-sha256>}
project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}

[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || {
  echo "Invalid realtime image version: $version" >&2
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
  /tmp/avlpilot-*-realtime-"$version") ;;
  *)
    echo "Refusing unexpected staging directory: $staging_dir" >&2
    exit 1
    ;;
esac

image_archive="$staging_dir/avl-network-realtime-$version.tar.gz"
source_archive="$staging_dir/avl-network-realtime-source-$version.tar.gz"
image_tar="$staging_dir/avl-network-realtime-$version.tar"
image_name="avl-network-realtime:$version"
for artifact in "$image_archive" "$source_archive"; do
  [[ -f "$artifact" ]] || {
    echo "Missing deployment artifact: $artifact" >&2
    exit 1
  }
done

actual_sha256=$(sha256sum "$image_archive" | awk '{print $1}')
[[ "$actual_sha256" == "$expected_sha256" ]] || {
  echo "Realtime image archive checksum mismatch." >&2
  exit 1
}

timestamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="/home/ubuntu/avl-network-backups/realtime-$version-$timestamp"
mkdir -m 0700 "$backup_dir"
tar -czf "$backup_dir/source-and-compose.tar.gz" \
  -C "$project_dir" src/realtime docker-compose.prod.yml

old_image=$(
  sudo docker inspect \
    --format '{{.Config.Image}}' \
    avl-network-prod-realtime-1
)
sudo cp "$project_dir/docker-compose.prod.yml" "$backup_dir/docker-compose.prod.yml"

deployed=false
rollback() {
  status=$?
  if [[ "$deployed" == "true" ]]; then
    echo "Realtime verification failed; restoring $old_image." >&2
    sudo cp "$backup_dir/docker-compose.prod.yml" "$project_dir/docker-compose.prod.yml"
    (
      cd "$project_dir"
      sudo docker compose \
        --env-file .env.production \
        -f docker-compose.prod.yml \
        up -d --no-deps --force-recreate realtime
    ) || true
  fi
  exit "$status"
}
trap rollback ERR

tar -xzf "$source_archive" -C "$project_dir"
grep -q "image: $image_name" "$project_dir/docker-compose.prod.yml"
tar -xzf "$image_archive" -C "$staging_dir"
sudo docker load -i "$image_tar"
sudo docker image inspect "$image_name" >/dev/null

cd "$project_dir"
sudo docker compose \
  --env-file .env.production \
  -f docker-compose.prod.yml \
  config --quiet
sudo docker compose \
  --env-file .env.production \
  -f docker-compose.prod.yml \
  up -d --no-deps --force-recreate realtime
deployed=true

health=
for _ in $(seq 1 24); do
  health=$(
    sudo docker inspect \
      --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
      avl-network-prod-realtime-1 2>/dev/null || true
  )
  printf 'realtime_health=%s\n' "$health"
  [[ "$health" == "healthy" ]] && break
  sleep 3
done
[[ "$health" == "healthy" ]]

actual_image=$(
  sudo docker inspect \
    --format '{{.Config.Image}}' \
    avl-network-prod-realtime-1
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
printf 'REALTIME_DEPLOY_OK image=%s backup=%s visibility=maintenance\n' \
  "$actual_image" "$backup_dir"
