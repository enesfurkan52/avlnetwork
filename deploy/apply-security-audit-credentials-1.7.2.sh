#!/usr/bin/env bash
set -euo pipefail
umask 077

archive=${1:?Usage: apply-security-audit-credentials-1.7.2.sh <archive> <sha256>}
expected_sha256=${2:?Usage: apply-security-audit-credentials-1.7.2.sh <archive> <sha256>}
project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}
secrets_dir=${AVL_SECRETS_DIR:-/etc/avl-network/secrets}

[[ "$project_dir" == "/home/ubuntu/avl-network" ]]
[[ "$secrets_dir" == "/etc/avl-network/secrets" ]]
[[ "$archive" == "/tmp/security-audit-credential-update-1.7.2.tar.gz" ]]
[[ -f "$archive" ]]

actual_sha256=$(sha256sum "$archive" | awk '{print $1}')
[[ "$actual_sha256" == "$expected_sha256" ]]

status_code() {
  curl -sS -o /dev/null -w '%{http_code}' "$1"
}

assert_maintenance() {
  local main_status api_status feed_status
  main_status=$(status_code https://aviation-lounge.com/)
  api_status=$(status_code https://api.aviation-lounge.com/api/v1/statistics/network)
  feed_status=$(status_code https://downloads-test.aviation-lounge.com/avlpilot/latest.yml)
  [[ "$main_status" == "503" ]]
  [[ "$api_status" == "503" ]]
  [[ "$feed_status" == "200" ]]
  printf 'maintenance_verified main=%s api=%s feed=%s\n' \
    "$main_status" "$api_status" "$feed_status"
}

assert_maintenance
sudo test -s "$secrets_dir/security_audit_access_key_id"
sudo test -s "$secrets_dir/security_audit_secret_access_key"
[[ "$(sudo stat -c '%a' "$secrets_dir/security_audit_access_key_id")" == "600" ]]
[[ "$(sudo stat -c '%a' "$secrets_dir/security_audit_secret_access_key")" == "600" ]]

cd "$project_dir"
timestamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="/home/ubuntu/avl-network-backups/pre-audit-credentials-$timestamp"
install -d -m 0700 "$backup_dir"
tar -czf "$backup_dir/source-before.tar.gz" \
  docker/load-secrets.sh scripts/account-security-maintenance.ts \
  deploy/verify-security-audit-access.mjs docker-compose.prod.yml \
  .env.example .env.production.example docs/security/single-account-review.md

restore_source() {
  local status=$?
  if [[ -f "$backup_dir/source-before.tar.gz" ]]; then
    tar -xzf "$backup_dir/source-before.tar.gz" -C "$project_dir" || true
  fi
  printf 'audit_credential_deploy_failed maintenance_remains_enabled=true\n' >&2
  exit "$status"
}
trap restore_source ERR

tar -xzf "$archive" -C "$project_dir"
chmod 0755 docker/load-secrets.sh
chmod 0700 deploy/apply-security-audit-credentials-1.7.2.sh

sudo docker compose --env-file .env.production -f docker-compose.prod.yml config --quiet
grep -q 'image: avl-network-app:1.7.1' docker-compose.prod.yml
grep -q 'image: avl-network-migration:1.7.4' docker-compose.prod.yml

sudo nice -n 10 ionice -c 3 docker build \
  --target migration \
  --tag avl-network-migration:1.7.4 \
  .
sudo docker image inspect avl-network-migration:1.7.4 >/dev/null

sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
  --profile tools run --rm --no-deps \
  --volume "$project_dir/deploy/verify-security-audit-access.mjs:/app/verify-security-audit-access.mjs:ro" \
  migration node /app/verify-security-audit-access.mjs
sudo docker compose --env-file .env.production -f docker-compose.prod.yml \
  --profile tools run --rm migration \
  node --import tsx scripts/account-security-maintenance.ts

sudo install -m 0644 deploy/security/avl-account-security-maintenance.service \
  /etc/systemd/system/avl-account-security-maintenance.service
sudo install -m 0644 deploy/security/avl-account-security-maintenance.timer \
  /etc/systemd/system/avl-account-security-maintenance.timer
sudo systemctl daemon-reload
sudo systemctl enable --now avl-account-security-maintenance.timer
sudo systemctl is-enabled avl-account-security-maintenance.timer | grep -qx enabled
sudo systemctl is-active avl-account-security-maintenance.timer | grep -qx active

for service in app postgres redis realtime caddy; do
  container="avl-network-prod-$service-1"
  state=$(sudo docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container")
  [[ "$state" == "healthy" ]]
done
assert_maintenance

trap - ERR
printf 'SECURITY_AUDIT_CREDENTIAL_DEPLOY_OK backup=%s maintenance_remains_enabled=true\n' "$backup_dir"
