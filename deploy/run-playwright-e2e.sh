#!/usr/bin/env bash
set -euo pipefail
umask 077

release_dir=${1:-}
test_grep=${2:-}
case "$release_dir" in
  /home/ubuntu/avl-network-releases/*) ;;
  *)
    echo "Usage: $0 /home/ubuntu/avl-network-releases/<release>" >&2
    exit 1
    ;;
esac
[[ -f "$release_dir/package-lock.json" ]]

playwright_image=mcr.microsoft.com/playwright@sha256:5b8f294aff9041b7191c34a4bab3ac270157a28774d4b0660e9743297b697e48
artifact_root=/home/ubuntu/avl-network-release-artifacts
stamp=$(date -u +%Y%m%dT%H%M%SZ)
artifact_dir="$artifact_root/e2e-$stamp"
install -d -m 0700 "$artifact_root" "$artifact_dir"

sudo docker image inspect "$playwright_image" >/dev/null
sudo docker run --rm --init --network host --ipc host \
  --memory 1536m --pids-limit 512 \
  --security-opt no-new-privileges:true \
  --volume "$release_dir:/source:ro" \
  --volume "$artifact_dir:/artifacts" \
  --tmpfs /tmp:rw,noexec,nosuid,size=256m \
  --env CI=1 \
  --env DEV_SEED_PASSWORD=E2E-Only-Flightdeck-2026! \
  --env PLAYWRIGHT_BASE_URL=http://127.0.0.1:43100 \
  --env PLAYWRIGHT_SKIP_WEBSERVER=true \
  --env PLAYWRIGHT_TEST_GREP="$test_grep" \
  "$playwright_image" \
  bash -lc '
    set -euo pipefail
    exec > >(tee /artifacts/console.log) 2>&1
    cp -a /source/. /work
    cd /work
    # Keep the bounded Chromium /tmp profile separate from the larger npm cache.
    npm ci --ignore-scripts --cache /work/.npm-cache
    status=0
    if [[ -n "${PLAYWRIGHT_TEST_GREP:-}" ]]; then
      ./node_modules/.bin/playwright test \
        --grep "$PLAYWRIGHT_TEST_GREP" || status=$?
    else
      npm run test:e2e || status=$?
    fi
    cp -a playwright-report test-results /artifacts/ 2>/dev/null || true
    exit "$status"
  '

chmod -R go-rwx "$artifact_dir"
printf 'playwright_e2e=passed artifacts=%s\n' "$artifact_dir"
