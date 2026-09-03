#!/usr/bin/env bash
set -euo pipefail

target=${AVL_ENV_FILE:-/home/ubuntu/avl-network/.env.production}
endpoint=${1:?Object Storage endpoint is required.}
region=${2:?Object Storage region is required.}
bucket=${3:?Object Storage bucket is required.}

case "$target" in
  /home/ubuntu/avl-network/.env.production) ;;
  *)
    echo "Refusing unexpected production environment file: $target" >&2
    exit 1
    ;;
esac

if [[ "$endpoint" != https://* ]]; then
  echo "Object Storage endpoint must use HTTPS." >&2
  exit 1
fi
if [[ ! "$region" =~ ^[a-z]{2}-[a-z]+-[0-9]+$ ]]; then
  echo "Invalid Object Storage region." >&2
  exit 1
fi
if [[ ! "$bucket" =~ ^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$ ]]; then
  echo "Invalid Object Storage bucket name." >&2
  exit 1
fi
if [[ ! -f "$target" ]]; then
  echo "Production environment file does not exist: $target" >&2
  exit 1
fi

timestamp=$(date -u +%Y%m%dT%H%M%SZ)
backup="${target}.before-object-storage-${timestamp}"
temporary=$(mktemp "${target}.tmp.XXXXXX")
cleanup() {
  rm -f "$temporary"
}
trap cleanup EXIT

cp -p "$target" "$backup"
chmod 0600 "$backup"

awk \
  -v endpoint="$endpoint" \
  -v region="$region" \
  -v bucket="$bucket" '
BEGIN {
  endpoint_seen = 0
  region_seen = 0
  bucket_seen = 0
}
/^OBJECT_STORAGE_ENDPOINT=/ {
  if (!endpoint_seen) print "OBJECT_STORAGE_ENDPOINT=" endpoint
  endpoint_seen = 1
  next
}
/^OBJECT_STORAGE_REGION=/ {
  if (!region_seen) print "OBJECT_STORAGE_REGION=" region
  region_seen = 1
  next
}
/^OBJECT_STORAGE_BUCKET=/ {
  if (!bucket_seen) print "OBJECT_STORAGE_BUCKET=" bucket
  bucket_seen = 1
  next
}
{
  print
}
END {
  if (!endpoint_seen) print "OBJECT_STORAGE_ENDPOINT=" endpoint
  if (!region_seen) print "OBJECT_STORAGE_REGION=" region
  if (!bucket_seen) print "OBJECT_STORAGE_BUCKET=" bucket
}
' "$target" >"$temporary"

chown --reference="$target" "$temporary"
chmod 0600 "$temporary"
mv "$temporary" "$target"
trap - EXIT

printf 'backup=%s\n' "$backup"
grep -E '^(OBJECT_STORAGE_ENDPOINT|OBJECT_STORAGE_REGION|OBJECT_STORAGE_BUCKET)=' \
  "$target"
stat -c 'permissions=%a owner=%U group=%G' "$target"
