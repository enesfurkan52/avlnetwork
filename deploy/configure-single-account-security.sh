#!/usr/bin/env bash
set -euo pipefail
umask 077

project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}
secrets_dir=${AVL_SECRETS_DIR:-/etc/avl-network/secrets}
env_file="$project_dir/.env.production"

[[ "$project_dir" == "/home/ubuntu/avl-network" ]] || {
  echo "Refusing unexpected project directory: $project_dir" >&2
  exit 1
}
[[ "$secrets_dir" == "/etc/avl-network/secrets" ]] || {
  echo "Refusing unexpected secrets directory: $secrets_dir" >&2
  exit 1
}
[[ -f "$env_file" ]] || {
  echo "Missing production environment file." >&2
  exit 1
}

timestamp=$(date -u +%Y%m%dT%H%M%SZ)
install -m 0600 "$env_file" "$env_file.before-single-account-$timestamp"

set_environment() {
  local name=$1
  local value=$2
  local temporary
  temporary=$(mktemp)
  awk -v key="$name" -v replacement="$name=$value" '
    BEGIN { found = 0 }
    index($0, key "=") == 1 { print replacement; found = 1; next }
    { print }
    END { if (!found) print replacement }
  ' "$env_file" >"$temporary"
  install -m 0600 "$temporary" "$env_file"
  rm -f "$temporary"
}

install_secret_if_missing() {
  local name=$1
  local prefix=${2:-}
  local target="$secrets_dir/$name"
  [[ -e "$target" ]] && return
  local temporary
  temporary=$(mktemp)
  printf '%s%s\n' "$prefix" "$(openssl rand -base64 48 | tr -d '\r\n')" >"$temporary"
  install -o root -g root -m 0600 "$temporary" "$target"
  rm -f "$temporary"
}

install -d -o root -g root -m 0700 "$secrets_dir"
install_secret_if_missing account_risk_hmac_keys "v20260728:"
install_secret_if_missing account_review_event_hmac_secret

set_environment WEBAUTHN_RP_ID aviation-lounge.com
set_environment WEBAUTHN_ORIGIN https://aviation-lounge.com
set_environment ACCOUNT_REVIEW_BREAK_GLASS_ENABLED false
set_environment ACCOUNT_REVIEW_BREAK_GLASS_ADMIN_USER_ID ""
set_environment SECURITY_AUDIT_BUCKET avl-security-audit-586794460608-us-east-1
set_environment SECURITY_AUDIT_ENDPOINT https://s3.us-east-1.amazonaws.com
set_environment SECURITY_AUDIT_REGION us-east-1
set_environment SECURITY_ALERTS_SNS_TOPIC_ARN ""

test "$(stat -c '%a' "$env_file")" = "600"
test "$(stat -c '%a' "$secrets_dir/account_risk_hmac_keys")" = "600"
test "$(stat -c '%a' "$secrets_dir/account_review_event_hmac_secret")" = "600"

printf 'single_account_security_configured backup=%s\n' \
  "$env_file.before-single-account-$timestamp"
