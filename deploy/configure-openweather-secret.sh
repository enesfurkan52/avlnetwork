#!/usr/bin/env bash
set -euo pipefail

target=${OPENWEATHER_SECRET_FILE:-/etc/avl-network/secrets/openweather_api_key}
case "$target" in
  /etc/avl-network/secrets/openweather_api_key) ;;
  *)
    echo "Refusing unexpected OpenWeather secret path." >&2
    exit 1
    ;;
esac

IFS= read -r api_key
api_key=${api_key%$'\r'}
if [[ ! "$api_key" =~ ^[A-Za-z0-9_-]{8,256}$ ]]; then
  echo "OpenWeather API key format is invalid." >&2
  exit 1
fi

timestamp=$(date -u +%Y%m%dT%H%M%SZ)
if [[ -s "$target" ]]; then
  cp -p "$target" "${target}.before-maps-1-${timestamp}"
  chmod 0600 "${target}.before-maps-1-${timestamp}"
fi

temporary=$(mktemp "${target}.tmp.XXXXXX")
cleanup() {
  rm -f "$temporary"
}
trap cleanup EXIT
printf '%s' "$api_key" >"$temporary"
chown root:root "$temporary"
chmod 0600 "$temporary"
mv "$temporary" "$target"
trap - EXIT

stat -c 'openweather_secret=stored permissions=%a owner=%U group=%G' "$target"
