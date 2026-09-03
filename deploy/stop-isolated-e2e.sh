#!/usr/bin/env bash
set -euo pipefail

release_dir=${1:-}
case "$release_dir" in
  /home/ubuntu/avl-network-releases/*) ;;
  *)
    echo "Usage: $0 /home/ubuntu/avl-network-releases/<release>" >&2
    exit 1
    ;;
esac

export AVL_SMOKE_SECRETS_DIR=/tmp/avl-professional-e2e-secrets
sudo --preserve-env=AVL_SMOKE_SECRETS_DIR docker compose \
  --project-name avl-professional-e2e \
  --env-file /home/ubuntu/avl-network/.env.production \
  --file "$release_dir/docker-compose.prod.yml" \
  --file "$release_dir/docker-compose.smoke.yml" \
  --file "$release_dir/docker-compose.e2e.yml" \
  down --volumes --remove-orphans
rm -f /tmp/avl-professional-e2e-secrets/*
rmdir /tmp/avl-professional-e2e-secrets >/dev/null 2>&1 || true
echo "isolated_e2e=stopped"
