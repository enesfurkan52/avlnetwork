#!/usr/bin/env bash
set -euo pipefail

release_dir=${1:-}
backup_path=${2:-}
stamp=$(date -u +%H%M%S)
project_name="avl-professional-smoke-$stamp"
smoke_secret_dir="/tmp/$project_name-secrets"

case "$release_dir" in
  /home/ubuntu/avl-network-releases/*) ;;
  *)
    echo "Usage: $0 /home/ubuntu/avl-network-releases/<release> /home/ubuntu/avl-network-backups/go-live-<UTC>/postgres.dump" >&2
    exit 1
    ;;
esac
case "$backup_path" in
  /home/ubuntu/avl-network-backups/go-live-*/postgres.dump) ;;
  *)
    echo "Refusing unexpected backup path: $backup_path" >&2
    exit 1
    ;;
esac

if [[ ! -f "$release_dir/docker-compose.prod.yml" ]]; then
  echo "Release compose file is missing." >&2
  exit 1
fi
if [[ ! -f "$release_dir/docker-compose.smoke.yml" ]]; then
  echo "Smoke compose override is missing." >&2
  exit 1
fi
if [[ ! -f "$backup_path" ]]; then
  echo "Production backup is missing." >&2
  exit 1
fi
if sudo docker ps --all --format '{{.Label "com.docker.compose.project"}}' |
  grep -Fxq "$project_name"; then
  echo "Refusing to reuse an existing smoke project." >&2
  exit 1
fi

compose=(
  sudo --preserve-env=AVL_SMOKE_SECRETS_DIR docker compose
  --project-name "$project_name"
  --env-file /home/ubuntu/avl-network/.env.production
  --file "$release_dir/docker-compose.prod.yml"
  --file "$release_dir/docker-compose.smoke.yml"
)

cleanup() {
  status=$?
  if [[ "$status" -ne 0 ]]; then
    "${compose[@]}" logs --no-color --tail 120 app realtime || true
  fi
  "${compose[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true
  rm -f \
    "$smoke_secret_dir/deepl_auth_key" \
    "$smoke_secret_dir/object_storage_access_key_id" \
    "$smoke_secret_dir/object_storage_secret_access_key"
  rmdir "$smoke_secret_dir" >/dev/null 2>&1 || true
  return "$status"
}
trap cleanup EXIT

if [[ -e "$smoke_secret_dir" ]]; then
  echo "Refusing to reuse the smoke secret directory." >&2
  exit 1
fi
install -d -m 0700 "$smoke_secret_dir"
openssl rand -hex -out "$smoke_secret_dir/object_storage_access_key_id" 16
openssl rand -hex -out "$smoke_secret_dir/object_storage_secret_access_key" 32
chmod 0600 "$smoke_secret_dir"/*
export AVL_SMOKE_SECRETS_DIR="$smoke_secret_dir"

"${compose[@]}" up --detach postgres redis

postgres_id=$("${compose[@]}" ps --quiet postgres)
redis_id=$("${compose[@]}" ps --quiet redis)
for _ in $(seq 1 60); do
  postgres_health=$(sudo docker inspect \
    --format '{{.State.Health.Status}}' "$postgres_id")
  redis_health=$(sudo docker inspect \
    --format '{{.State.Health.Status}}' "$redis_id")
  if [[ "$postgres_health" == "healthy" && "$redis_health" == "healthy" ]]; then
    break
  fi
  sleep 2
done
[[ "$postgres_health" == "healthy" ]]
[[ "$redis_health" == "healthy" ]]

"${compose[@]}" exec -T postgres sh -ec \
  'pg_restore --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --no-owner --no-privileges' \
  <"$backup_path"

"${compose[@]}" --profile tools run --rm migration \
  ./node_modules/.bin/prisma migrate deploy

"${compose[@]}" up --detach app realtime
app_id=$("${compose[@]}" ps --quiet app)
realtime_id=$("${compose[@]}" ps --quiet realtime)
for _ in $(seq 1 90); do
  app_health=$(sudo docker inspect --format '{{.State.Health.Status}}' "$app_id")
  realtime_health=$(sudo docker inspect \
    --format '{{.State.Health.Status}}' "$realtime_id")
  if [[ "$app_health" == "healthy" && "$realtime_health" == "healthy" ]]; then
    break
  fi
  sleep 2
done
[[ "$app_health" == "healthy" ]]
[[ "$realtime_health" == "healthy" ]]

"${compose[@]}" exec -T app node - <<'NODE'
const checks = [
  ["/", [200, 307], {}],
  ["/tr", [307], {}],
  ["/", [307], { "x-avl-client-ip": "88.255.1.2" }],
  ["/tr", [200], { "x-avl-client-ip": "88.255.1.2" }],
  ["/api/v1/statistics/network", [200], {}],
  [
    "/api/v1/admin/revisions/announcement/00000000-0000-0000-0000-000000000000",
    [401],
    {},
  ],
  ["/api/v1/admin/overview", [401], {}],
  ["/api/v1/admin/support", [401], {}],
  ["/api/v1/notifications", [401], {}],
];
for (const [path, expected, headers] of checks) {
  const response = await fetch(`http://127.0.0.1:3000${path}`, {
    headers,
    redirect: "manual",
  });
  console.log(`${path}=${response.status}`);
  if (!expected.includes(response.status)) {
    console.log((await response.text()).slice(0, 1000));
    process.exit(1);
  }
  if (path === "/tr" && headers["x-avl-client-ip"]) {
    const body = await response.text();
    const htmlLang = body.match(/<html[^>]*lang="([^"]+)"/)?.[1] ?? null;
    const contentLanguage = response.headers.get("content-language");
    console.log(
      `/tr htmlLang=${htmlLang} contentLanguage=${contentLanguage}`,
    );
    if (htmlLang !== "tr" || contentLanguage !== "tr") process.exit(1);
  }
  const setCookie = response.headers.get("set-cookie");
  if (setCookie?.includes("AVL_LOCALE")) {
    console.log(`/tr legacyLocaleCookie=${setCookie}`);
    process.exit(1);
  }
}

NODE

"${compose[@]}" exec -T postgres sh -ec \
  'psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --tuples-only --command "
    SELECT count(*) FROM _prisma_migrations
    WHERE migration_name = '\''20260725143200_content_revision_history'\''
      AND finished_at IS NOT NULL;
    SELECT count(*) FROM _prisma_migrations
    WHERE migration_name = '\''20260728143000_single_account_review'\''
      AND finished_at IS NOT NULL;
    SELECT count(*) FROM _prisma_migrations
    WHERE migration_name = '\''20260728213000_professional_operations_expand'\''
      AND finished_at IS NOT NULL;
    SELECT to_regclass('\''\"ContentRevision\"'\'');
    SELECT to_regclass('\''\"TicketEvent\"'\'');
    SELECT to_regclass('\''\"OperationalMetricRollup\"'\'');
    SELECT \"minimumVersion\" || '\''/'\'' || \"latestVersion\"
    FROM \"ClientPolicy\" LIMIT 1;
  "'

main_status=$(curl --silent --output /dev/null --write-out '%{http_code}' \
  https://aviation-lounge.com/)
api_status=$(curl --silent --output /dev/null --write-out '%{http_code}' \
  https://api.aviation-lounge.com/)
feed_status=$(curl --silent --output /dev/null --write-out '%{http_code}' \
  https://downloads-test.aviation-lounge.com/avlpilot/latest.yml)
velopack_status=$(curl --silent --output /dev/null --write-out '%{http_code}' \
  https://downloads-test.aviation-lounge.com/avlpilot/velopack/releases.win.json)
[[ "$main_status" == "503" ]]
[[ "$api_status" == "503" ]]
[[ "$feed_status" == "200" ]]
[[ "$velopack_status" == "200" ]]

printf 'app=%s realtime=%s main=%s api=%s feed=%s velopack=%s\n' \
  "$app_health" "$realtime_health" "$main_status" "$api_status" "$feed_status" "$velopack_status"
echo "isolated_staging_images=passed"
