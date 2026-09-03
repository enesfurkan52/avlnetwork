#!/usr/bin/env bash
set -euo pipefail
umask 077

project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}
artifact_dir=${AVL_RELEASE_ARTIFACT_DIR:-/home/ubuntu/avl-network-release-artifacts}

[[ "$project_dir" == "/home/ubuntu/avl-network" ]] || {
  echo "Refusing unexpected project directory: $project_dir" >&2
  exit 1
}
[[ "$artifact_dir" == "/home/ubuntu/avl-network-release-artifacts" ]] || {
  echo "Refusing unexpected artifact directory: $artifact_dir" >&2
  exit 1
}

cd "$project_dir"
command -v trivy >/dev/null 2>&1 || {
  echo "Trivy is required for the production release gate." >&2
  exit 1
}
command -v jq >/dev/null 2>&1 || {
  echo "jq is required to validate the generated SBOM." >&2
  exit 1
}

if grep -E '^[[:space:]]*image:[[:space:]]+(postgres|redis|caddy):' \
  docker-compose.prod.yml | grep -v '@sha256:'; then
  echo "External runtime images must be pinned by digest." >&2
  exit 1
fi
if grep -E '^FROM node:' Dockerfile | grep -v '@sha256:'; then
  echo "Dockerfile base images must be pinned by digest." >&2
  exit 1
fi

install -d -m 0700 "$artifact_dir"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
release_dir="$artifact_dir/$stamp"
install -d -m 0700 "$release_dir"

node_image=node:24.18.0-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d
node_audit=(
  sudo docker run
  --rm
  --read-only
  --tmpfs /tmp:rw,noexec,nosuid,size=128m
  --volume "$project_dir/package.json:/workspace/package.json:ro"
  --volume "$project_dir/package-lock.json:/workspace/package-lock.json:ro"
  --workdir /workspace
  "$node_image"
)
"${node_audit[@]}" npm audit \
  --cache /tmp/npm-cache \
  --omit=dev \
  --audit-level=high
"${node_audit[@]}" npm sbom \
  --cache /tmp/npm-cache \
  --package-lock-only \
  --sbom-format cyclonedx \
  >"$release_dir/npm-cyclonedx.json"
jq --exit-status \
  '.bomFormat == "CycloneDX" and (.components | type == "array")' \
  "$release_dir/npm-cyclonedx.json" >/dev/null

compose_config=$(
  sudo docker compose \
    --env-file .env.production \
    -f docker-compose.prod.yml \
    --profile tools \
    config --format json
)
mapfile -t images < <(
  python3 -c '
import json
import sys

services = json.load(sys.stdin)["services"]
for service in ("app", "realtime", "migration"):
    image = services.get(service, {}).get("image")
    if not image:
        raise SystemExit(f"Missing image for {service}")
    print(image)
' <<<"$compose_config"
)
for image in "${images[@]}"; do
  sudo docker image inspect "$image" >/dev/null
  safe_name=${image//[:\/]/-}
  sudo trivy image \
    --quiet \
    --exit-code 1 \
    --severity HIGH,CRITICAL \
    --ignore-unfixed \
    --format json \
    --output "$release_dir/trivy-$safe_name.json" \
    "$image"
  sudo chown "$(id -u):$(id -g)" "$release_dir/trivy-$safe_name.json"
done

chmod 0600 "$release_dir"/*
sha256sum "$release_dir"/* >"$release_dir/SHA256SUMS"
chmod 0600 "$release_dir/SHA256SUMS"
printf 'supply_chain_gate=passed artifacts=%s\n' "$release_dir"
