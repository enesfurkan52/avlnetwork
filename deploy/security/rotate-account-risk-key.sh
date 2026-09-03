#!/usr/bin/env bash
set -euo pipefail

secret_file=${1:-/etc/avl-network/secrets/account_risk_hmac_keys}
case "$secret_file" in
  /etc/avl-network/secrets/account_risk_hmac_keys) ;;
  *)
    echo "Refusing unexpected risk-key path: $secret_file" >&2
    exit 1
    ;;
esac

if [[ ! -f "$secret_file" ]]; then
  echo "Risk-key file is missing: $secret_file" >&2
  exit 1
fi

version="v$(date -u +%Y%m%d)"
current=$(tr -d '\r\n' <"$secret_file")
if [[ ",$current," == *",$version:"* ]]; then
  echo "Risk key $version already exists; no change made."
  exit 0
fi

new_secret=$(openssl rand -base64 48 | tr -d '\r\n')
IFS=',' read -r -a previous <<<"$current"
entries=("$version:$new_secret")
for entry in "${previous[@]}"; do
  [[ -n "$entry" ]] || continue
  entries+=("$entry")
  [[ ${#entries[@]} -ge 3 ]] && break
done

directory=$(dirname "$secret_file")
temporary=$(mktemp "$directory/.account-risk-hmac.XXXXXX")
trap 'rm -f "$temporary"' EXIT
(
  IFS=','
  printf '%s\n' "${entries[*]}"
) >"$temporary"
chmod 0600 "$temporary"
chown root:root "$temporary"
mv -f "$temporary" "$secret_file"
trap - EXIT
echo "Installed account-risk HMAC key $version with at most two retained predecessors."
