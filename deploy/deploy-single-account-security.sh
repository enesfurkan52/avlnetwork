#!/usr/bin/env bash
set -euo pipefail
umask 077

archive=${1:?Usage: deploy-single-account-security.sh <archive> <sha256>}
expected_sha256=${2:?Usage: deploy-single-account-security.sh <archive> <sha256>}
project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}

[[ "$project_dir" == "/home/ubuntu/avl-network" ]] || {
  echo "Refusing unexpected project directory: $project_dir" >&2
  exit 1
}
case "$archive" in
  /tmp/avlpilot-security-app-1.7.1/avl-network-app-source-1.7.1.tar.gz) ;;
  *) echo "Refusing unexpected deployment archive: $archive" >&2; exit 1 ;;
esac
[[ -f "$archive" ]] || { echo "Deployment archive is missing." >&2; exit 1; }
actual_sha256=$(sha256sum "$archive" | awk '{print $1}')
[[ "$actual_sha256" == "$expected_sha256" ]] || {
  echo "Deployment archive checksum mismatch." >&2
  exit 1
}

main_status=$(curl -sS -o /dev/null -w '%{http_code}' https://aviation-lounge.com/)
api_status=$(curl -sS -o /dev/null -w '%{http_code}' https://api.aviation-lounge.com/api/v1/statistics/network)
feed_status=$(curl -sS -o /dev/null -w '%{http_code}' https://downloads-test.aviation-lounge.com/avlpilot/latest.yml)
[[ "$main_status" == "503" && "$api_status" == "503" && "$feed_status" == "200" ]] || {
  echo "Maintenance precondition failed: main=$main_status api=$api_status feed=$feed_status" >&2
  exit 1
}

cd "$project_dir"
timestamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="/home/ubuntu/avl-network-backups/pre-single-account-$timestamp"
install -d -m 0700 "$backup_dir"
tar -czf "$backup_dir/source-compose-schema.tar.gz" \
  Dockerfile docker-compose.prod.yml prisma src scripts deploy \
  package.json package-lock.json
cp docker-compose.prod.yml "$backup_dir/docker-compose.prod.yml"
old_image=$(sudo docker inspect --format '{{.Config.Image}}' avl-network-prod-app-1)

database_counts() {
  sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
    exec -T postgres sh -ec '
      export PGPASSWORD="$(cat /run/secrets/postgres_password)"
      psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc \
        "select count(*) from \"User\"; select count(*) from \"FlightPlan\";"
    '
}

mapfile -t before_counts < <(database_counts)
[[ ${#before_counts[@]} -eq 2 ]]

deployed=false
rollback_app() {
  status=$?
  if [[ "$deployed" == "true" ]]; then
    echo "App verification failed; restoring $old_image." >&2
    cp "$backup_dir/docker-compose.prod.yml" "$project_dir/docker-compose.prod.yml"
    sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
      up -d --no-deps --force-recreate app || true
  fi
  exit "$status"
}
trap rollback_app ERR

tar -xzf "$archive" -C "$project_dir"
install -m 0700 "$0" "$project_dir/deploy/deploy-single-account-security.sh"
chmod 0700 deploy/configure-single-account-security.sh \
  deploy/deploy-single-account-security.sh deploy/verify-backup-restore.sh \
  deploy/security/*.sh 2>/dev/null || true
chmod 0644 deploy/security/*.service deploy/security/*.timer 2>/dev/null || true

sudo docker compose --env-file .env.production -f docker-compose.prod.yml config --quiet
grep -q 'image: avl-network-app:1.7.1' docker-compose.prod.yml
grep -q 'image: avl-network-migration:1.7.1' docker-compose.prod.yml
sudo docker image inspect avl-network-app:1.7.1 >/dev/null
sudo docker image inspect avl-network-migration:1.7.1 >/dev/null

sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
  --profile tools run --rm --no-deps migration npx prisma migrate status || true
sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
  --profile tools run --rm --no-deps migration npx prisma migrate deploy

mapfile -t after_counts < <(database_counts)
[[ ${#after_counts[@]} -eq 2 ]]
[[ "${before_counts[0]}" == "${after_counts[0]}" ]]
[[ "${before_counts[1]}" == "${after_counts[1]}" ]]
sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
  exec -T postgres sh -ec '
    export PGPASSWORD="$(cat /run/secrets/postgres_password)"
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc \
      "select count(*) from information_schema.tables where table_schema = '\''public'\'' and table_name in ('\''RegistrationApplication'\'', '\''DuplicateReviewCase'\'', '\''AccountReviewEvent'\'');"
  ' | grep -qx '3'

sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
  up -d --no-deps --force-recreate app
deployed=true

health=
for _ in $(seq 1 30); do
  health=$(sudo docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' avl-network-prod-app-1 2>/dev/null || true)
  printf 'app_health=%s\n' "$health"
  [[ "$health" == "healthy" ]] && break
  sleep 3
done
[[ "$health" == "healthy" ]]
[[ "$(sudo docker inspect --format '{{.Config.Image}}' avl-network-prod-app-1)" == "avl-network-app:1.7.1" ]]

for service in postgres redis realtime; do
  container="avl-network-prod-$service-1"
  state=$(sudo docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container")
  [[ "$state" == "healthy" ]] || { echo "$service is not healthy: $state" >&2; false; }
done

main_status=$(curl -sS -o /dev/null -w '%{http_code}' https://aviation-lounge.com/)
api_status=$(curl -sS -o /dev/null -w '%{http_code}' https://api.aviation-lounge.com/api/v1/statistics/network)
feed_status=$(curl -sS -o /dev/null -w '%{http_code}' https://downloads-test.aviation-lounge.com/avlpilot/latest.yml)
[[ "$main_status" == "503" && "$api_status" == "503" && "$feed_status" == "200" ]]

trap - ERR
deployed=false
printf 'SINGLE_ACCOUNT_DEPLOY_OK users=%s flight_plans=%s backup=%s main=%s api=%s feed=%s\n' \
  "${after_counts[0]}" "${after_counts[1]}" "$backup_dir" \
  "$main_status" "$api_status" "$feed_status"
