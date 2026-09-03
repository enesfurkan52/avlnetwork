#!/usr/bin/env bash
set -euo pipefail

secret_file=${1:-/etc/avl-network/secrets/openweather_api_key}
case "$secret_file" in
  /etc/avl-network/secrets/openweather_api_key) ;;
  *)
    echo "Refusing unexpected OpenWeather secret path." >&2
    exit 1
    ;;
esac
if ! sudo test -s "$secret_file"; then
  echo "OpenWeather secret is missing or empty." >&2
  exit 1
fi

api_key=$(sudo cat "$secret_file" | tr -d '\r\n')
if [[ ! "$api_key" =~ ^[A-Za-z0-9_-]{8,256}$ ]]; then
  echo "OpenWeather API key format is invalid." >&2
  exit 1
fi

temporary_directory=$(mktemp -d)
cleanup() {
  rm -f \
    "$temporary_directory/request.curl" \
    "$temporary_directory/headers" \
    "$temporary_directory/tile"
  rmdir "$temporary_directory" >/dev/null 2>&1 || true
}
trap cleanup EXIT
chmod 0700 "$temporary_directory"

printf 'url = "https://tile.openweathermap.org/map/clouds_new/0/0/0.png?appid=%s"\n' \
  "$api_key" >"$temporary_directory/request.curl"
chmod 0600 "$temporary_directory/request.curl"

status=$(
  curl --config "$temporary_directory/request.curl" \
    --silent --show-error --max-time 15 \
    --dump-header "$temporary_directory/headers" \
    --output "$temporary_directory/tile" \
    --write-out '%{http_code}'
)
content_type=$(
  awk 'BEGIN { IGNORECASE=1 } /^content-type:/ {
    sub(/\r$/, "", $0)
    sub(/^[^:]+:[[:space:]]*/, "", $0)
    value=$0
  } END { print value }' "$temporary_directory/headers"
)
size=$(wc -c <"$temporary_directory/tile")

if [[ "$status" != "200" ]]; then
  echo "OpenWeather Maps 1.0 check failed (HTTP $status)." >&2
  exit 1
fi
if [[ "$content_type" != image/* ]]; then
  echo "OpenWeather Maps 1.0 returned a non-image response." >&2
  exit 1
fi
if (( size == 0 || size > 2097152 )); then
  echo "OpenWeather Maps 1.0 returned an invalid tile size." >&2
  exit 1
fi

printf 'openweather_maps_1=passed content_type=%s bytes=%s\n' \
  "$content_type" "$size"
