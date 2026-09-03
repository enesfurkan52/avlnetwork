#!/bin/sh
set -eu

read_secret() {
  variable_name="$1"
  secret_name="$2"
  secret_path="/run/secrets/$secret_name"
  if [ -r "$secret_path" ]; then
    secret_value=$(tr -d '\r\n' <"$secret_path")
    export "$variable_name=$secret_value"
  fi
}

urlencode_secret() {
  node -e '
    let value = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => { value += chunk; });
    process.stdin.on("end", () => process.stdout.write(encodeURIComponent(value.trim())));
  '
}

if [ -r /run/secrets/postgres_password ]; then
  encoded_postgres_password=$(urlencode_secret </run/secrets/postgres_password)
  export DATABASE_URL="postgresql://${POSTGRES_USER}:${encoded_postgres_password}@postgres:5432/${POSTGRES_DB}?schema=public"
fi

if [ -r /run/secrets/redis_password ]; then
  encoded_redis_password=$(urlencode_secret </run/secrets/redis_password)
  export REDIS_URL="redis://:${encoded_redis_password}@redis:6379"
fi

read_secret AUTH_ACCESS_TOKEN_SECRET auth_access_token_secret
read_secret AUTH_ACCESS_TOKEN_PREVIOUS_SECRET auth_access_token_previous_secret
read_secret AUTH_TOKEN_HASH_SECRET auth_token_hash_secret
read_secret NETWORK_TICKET_HASH_SECRET network_ticket_hash_secret
read_secret VOICE_TICKET_HASH_SECRET voice_ticket_hash_secret
read_secret LIVEKIT_API_KEY livekit_api_key
read_secret LIVEKIT_API_SECRET livekit_api_secret
read_secret ADMIN_TOTP_ENCRYPTION_KEYS admin_totp_encryption_keys
read_secret ACCOUNT_RISK_HMAC_KEYS account_risk_hmac_keys
read_secret ACCOUNT_REVIEW_EVENT_HMAC_SECRET account_review_event_hmac_secret
read_secret RESEND_API_KEY resend_api_key
read_secret OPENWEATHER_API_KEY openweather_api_key
read_secret OBJECT_STORAGE_ACCESS_KEY_ID object_storage_access_key_id
read_secret OBJECT_STORAGE_SECRET_ACCESS_KEY object_storage_secret_access_key
read_secret SECURITY_AUDIT_ACCESS_KEY_ID security_audit_access_key_id
read_secret SECURITY_AUDIT_SECRET_ACCESS_KEY security_audit_secret_access_key

if [ "$(id -u)" -eq 0 ]; then
  exec setpriv --reuid=node --regid=node --init-groups "$@"
fi

exec "$@"
