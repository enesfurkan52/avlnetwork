#!/usr/bin/env bash
set -euo pipefail

project_dir=${AVL_PROJECT_DIR:-/home/ubuntu/avl-network}
[[ "$project_dir" == "/home/ubuntu/avl-network" ]]
cd "$project_dir"
compose=(sudo docker compose --env-file .env.production -f docker-compose.prod.yml)

for service in app postgres redis realtime caddy; do
  container="avl-network-prod-$service-1"
  state=$(sudo docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container")
  [[ "$state" == "healthy" ]] || { echo "$service is not healthy: $state" >&2; exit 1; }
done
[[ "$(sudo docker inspect --format '{{.Config.Image}}' avl-network-prod-app-1)" == "avl-network-app:1.7.1" ]]

database_result=$("${compose[@]}" exec -T postgres sh -ec '
  export PGPASSWORD="$(cat /run/secrets/postgres_password)"
  psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "
    select count(*) from \"User\";
    select count(*) from \"FlightPlan\";
    select count(*) from information_schema.tables
      where table_schema = '\''public'\''
        and table_name in ('\''RegistrationApplication'\'', '\''DuplicateReviewCase'\'', '\''AccountReviewEvent'\'');
    select count(*) from pg_trigger
      where tgname in ('\''AccountReviewEvent_append_only_update'\'', '\''AccountReviewEvent_append_only_delete'\'')
        and not tgisinternal;
    select count(*) from \"_prisma_migrations\"
      where migration_name = '\''20260728143000_single_account_review'\''
        and finished_at is not null and rolled_back_at is null;
  "
')
mapfile -t checks <<<"$database_result"
[[ "${checks[0]}" == "25" ]]
[[ "${checks[1]}" == "35" ]]
[[ "${checks[2]}" == "3" ]]
[[ "${checks[3]}" == "2" ]]
[[ "${checks[4]}" == "1" ]]

challenge_status=$(sudo docker exec avl-network-prod-app-1 node -e '
  fetch("http://127.0.0.1:3000/api/v1/auth/registration/challenge", {
    method: "POST",
    headers: { origin: "https://aviation-lounge.com", "x-avl-client-ip": "203.0.113.10" }
  }).then(async response => {
    const body = await response.json();
    if (!body.challengeId || !body.nonce || !body.expiresAtUtc) {
      console.error(`challenge_shape status=${response.status} keys=${Object.keys(body).sort().join(",")}`);
      process.exit(2);
    }
    process.stdout.write(String(response.status));
  }).catch(() => process.exit(3));
')
[[ "$challenge_status" == "200" ]]

main_status=$(curl -sS -o /dev/null -w '%{http_code}' https://aviation-lounge.com/)
api_status=$(curl -sS -o /dev/null -w '%{http_code}' https://api.aviation-lounge.com/api/v1/statistics/network)
feed_status=$(curl -sS -o /dev/null -w '%{http_code}' https://downloads-test.aviation-lounge.com/avlpilot/latest.yml)
[[ "$main_status" == "503" && "$api_status" == "503" && "$feed_status" == "200" ]]

if sudo docker logs --since 10m avl-network-prod-app-1 2>&1 | grep -Eqi \
  'Unhandled|PrismaClientKnownRequestError|FATAL|panic'; then
  echo "Unexpected app error found in recent logs." >&2
  exit 1
fi

printf 'SINGLE_ACCOUNT_RUNTIME_OK users=%s flight_plans=%s challenge=%s main=%s api=%s feed=%s\n' \
  "${checks[0]}" "${checks[1]}" "$challenge_status" \
  "$main_status" "$api_status" "$feed_status"
