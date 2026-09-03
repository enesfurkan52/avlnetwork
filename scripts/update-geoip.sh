#!/usr/bin/env bash
set -euo pipefail

target_dir=${GEOIP_TARGET_DIR:-/var/lib/avl-network/geoip}
month=${DBIP_MONTH:-$(date -u +%Y-%m)}
source_url="https://download.db-ip.com/free/dbip-country-lite-${month}.mmdb.gz"

case "$target_dir" in
  /var/lib/avl-network/geoip) ;;
  *) echo "Refusing unsafe GeoIP target directory: $target_dir" >&2; exit 1 ;;
esac

install -d -m 0755 "$target_dir"
temporary_dir=$(mktemp -d /tmp/avl-geoip.XXXXXX)
case "$temporary_dir" in
  /tmp/avl-geoip.*) ;;
  *) echo "Refusing unsafe temporary directory" >&2; exit 1 ;;
esac
cleanup() { rm -rf -- "$temporary_dir"; }
trap cleanup EXIT

archive="$temporary_dir/country.mmdb.gz"
database="$temporary_dir/country.mmdb"

curl \
  --fail \
  --silent \
  --show-error \
  --proto '=https' \
  --tlsv1.2 \
  --location \
  --max-redirs 2 \
  "$source_url" \
  --output "$archive"

test "$(stat -c %s "$archive")" -gt 100000
gzip -t "$archive"
gzip -dc "$archive" > "$database"
test "$(stat -c %s "$database")" -gt 1000000
grep -a -q 'MaxMind.com' "$database"

sha256sum "$database" > "$temporary_dir/SHA256SUMS"
if [[ -f "$target_dir/dbip-country-lite.mmdb" ]]; then
  install -m 0644 \
    "$target_dir/dbip-country-lite.mmdb" \
    "$target_dir/dbip-country-lite.previous.mmdb"
fi
install -m 0644 "$database" "$target_dir/dbip-country-lite.mmdb.new"
mv -f "$target_dir/dbip-country-lite.mmdb.new" \
  "$target_dir/dbip-country-lite.mmdb"
install -m 0644 "$temporary_dir/SHA256SUMS" "$target_dir/SHA256SUMS"

printf 'Installed DB-IP Country Lite %s (%s bytes)\n' \
  "$month" \
  "$(stat -c %s "$target_dir/dbip-country-lite.mmdb")"
