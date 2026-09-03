#!/usr/bin/env bash
set -euo pipefail

project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}
secrets_dir=${AVL_SECRETS_DIR:-/etc/avl-network/secrets}

case "$project_dir" in
  /home/ubuntu/avl-network) ;;
  *)
    echo "Refusing unexpected project directory: $project_dir" >&2
    exit 1
    ;;
esac

cd "$project_dir"

if ! sudo test -f .env.production; then
  echo "Missing .env.production." >&2
  exit 1
fi

read_environment_value() {
  local name=$1
  local value
  value=$(sudo sed -n "s/^${name}=//p" .env.production | tail -n 1 | tr -d '\r')
  value=${value#\"}
  value=${value%\"}
  printf '%s' "$value"
}

require_environment_value() {
  local name=$1
  local value
  value=$(read_environment_value "$name")
  if [[ -z "$value" ]]; then
    echo "Missing production environment value: $name" >&2
    exit 1
  fi
  printf '%s' "$value"
}

require_secret_file() {
  local name=$1
  local path="$secrets_dir/$name"
  if ! sudo test -s "$path"; then
    echo "Missing or empty production secret: $name" >&2
    exit 1
  fi
  local permissions
  permissions=$(sudo stat -c '%a' "$path")
  if (( (8#$permissions & 077) != 0 )); then
    echo "Production secret has unsafe permissions: $name ($permissions)" >&2
    exit 1
  fi
}

required_secrets=(
  openweather_api_key
  object_storage_access_key_id
  object_storage_secret_access_key
)
for secret in "${required_secrets[@]}"; do
  require_secret_file "$secret"
done
storage_endpoint=$(require_environment_value OBJECT_STORAGE_ENDPOINT)
storage_region=$(require_environment_value OBJECT_STORAGE_REGION)
storage_bucket=$(require_environment_value OBJECT_STORAGE_BUCKET)
weather_enabled=$(require_environment_value NEXT_PUBLIC_RADAR_WEATHER_ENABLED)

if [[ "$storage_endpoint" != https://* ]]; then
  echo "OBJECT_STORAGE_ENDPOINT must use HTTPS." >&2
  exit 1
fi
if [[ "$weather_enabled" != "true" ]]; then
  echo "NEXT_PUBLIC_RADAR_WEATHER_ENABLED must be true for production acceptance." >&2
  exit 1
fi
if [[ ! "$storage_region" =~ ^[A-Za-z0-9._-]{2,64}$ ]]; then
  echo "OBJECT_STORAGE_REGION has an invalid format." >&2
  exit 1
fi
if [[ ! "$storage_bucket" =~ ^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$ ]]; then
  echo "OBJECT_STORAGE_BUCKET has an invalid format." >&2
  exit 1
fi

bash "$project_dir/deploy/verify-openweather-maps-1.sh" \
  "$secrets_dir/openweather_api_key"

echo "translation_mode=manual_bilingual"

storage_status=$(
  curl --silent --show-error --max-time 15 \
    --output /dev/null --write-out '%{http_code}' \
    "${storage_endpoint%/}/$storage_bucket"
)
case "$storage_status" in
  200 | 401 | 403 | 404) ;;
  *)
    echo "Object Storage endpoint check failed (HTTP $storage_status)." >&2
    exit 1
    ;;
esac

echo "production_preflight=passed"
