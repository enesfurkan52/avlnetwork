#!/usr/bin/env bash
set -euo pipefail
umask 077

duration_seconds=${AVL_SOAK_DURATION_SECONDS:-1800}
sample_seconds=${AVL_SOAK_SAMPLE_SECONDS:-60}
artifact_root=${AVL_RELEASE_ARTIFACT_DIR:-/home/ubuntu/avl-network-release-artifacts}
app_container=${AVL_SOAK_APP_CONTAINER:-avl-professional-e2e-app-1}
realtime_container=${AVL_SOAK_REALTIME_CONTAINER:-avl-professional-e2e-realtime-1}
app_url=${AVL_SOAK_APP_URL:-http://127.0.0.1:43100}

[[ "$duration_seconds" =~ ^[0-9]+$ ]] && ((duration_seconds >= 300))
[[ "$sample_seconds" =~ ^[0-9]+$ ]] && ((sample_seconds >= 10))
[[ "$artifact_root" == "/home/ubuntu/avl-network-release-artifacts" ]]
[[ "$app_container" =~ ^[a-zA-Z0-9_.-]+$ ]]
[[ "$realtime_container" =~ ^[a-zA-Z0-9_.-]+$ ]]
[[ "$app_url" == "http://127.0.0.1:43100" ]]

stamp=$(date -u +%Y%m%dT%H%M%SZ)
artifact_dir="$artifact_root/soak-$stamp"
install -d -m 0700 "$artifact_dir"
samples="$artifact_dir/samples.tsv"
summary="$artifact_dir/summary.txt"
printf 'timestamp\tservice\trss_kib\tfd_count\tpid_count\testablished\tlisteners\n' >"$samples"

container_pid() {
  docker inspect --format '{{.State.Pid}}' "$1"
}

sample_container() {
  local service=$1
  local container=$2
  local init_pid
  local cgroup_path
  local cgroup_procs
  local rss_kib=0
  local fd_count=0
  local pid_count=0
  local established=0
  local listeners=0

  init_pid=$(container_pid "$container")
  [[ "$init_pid" =~ ^[0-9]+$ ]] && ((init_pid > 1))
  cgroup_path=$(awk -F: '$1 == "0" { print $3 }' "/proc/$init_pid/cgroup")
  cgroup_procs="/sys/fs/cgroup$cgroup_path/cgroup.procs"
  [[ -r "$cgroup_procs" ]]

  while read -r pid; do
    [[ "$pid" =~ ^[0-9]+$ ]] || continue
    [[ -r "/proc/$pid/status" ]] || continue
    rss_kib=$(
      awk -v total="$rss_kib" '
        $1 == "VmRSS:" { print total + $2; found = 1 }
        END { if (!found) print total }
      ' "/proc/$pid/status"
    )
    if [[ -d "/proc/$pid/fd" ]]; then
      fd_count=$((fd_count + $(find "/proc/$pid/fd" -mindepth 1 -maxdepth 1 2>/dev/null | wc -l)))
    fi
    pid_count=$((pid_count + 1))
  done <"$cgroup_procs"

  if [[ -r "/proc/$init_pid/net/tcp" ]]; then
    established=$(
      awk 'NR > 1 && $4 == "01" { count++ } END { print count + 0 }' \
        "/proc/$init_pid/net/tcp" "/proc/$init_pid/net/tcp6"
    )
    listeners=$(
      awk 'NR > 1 && $4 == "0A" { count++ } END { print count + 0 }' \
        "/proc/$init_pid/net/tcp" "/proc/$init_pid/net/tcp6"
    )
  fi

  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    "$service" "$rss_kib" "$fd_count" "$pid_count" "$established" "$listeners" \
    >>"$samples"
}

median_for_window() {
  local service=$1
  local column=$2
  local window=$3
  awk -F '\t' -v service="$service" -v column="$column" \
    '$2 == service { print $column }' "$samples" |
    if [[ "$window" == "first" ]]; then
      head -n 5
    else
      tail -n 5
    fi |
    sort -n |
    awk '
      { values[NR] = $1 }
      END {
        if (NR == 0) exit 1
        if (NR % 2) print values[(NR + 1) / 2]
        else print (values[NR / 2] + values[NR / 2 + 1]) / 2
      }
    '
}

percentage_growth() {
  awk -v first="$1" -v last="$2" '
    BEGIN {
      if (first <= 0) {
        print (last <= first ? 0 : 100)
      } else {
        printf "%.3f", ((last - first) / first) * 100
      }
    }
  '
}

assert_growth() {
  local service=$1
  local label=$2
  local column=$3
  local limit=$4
  local first
  local last
  local growth

  first=$(median_for_window "$service" "$column" first)
  last=$(median_for_window "$service" "$column" last)
  growth=$(percentage_growth "$first" "$last")
  printf '%s_%s first_median=%s last_median=%s growth_percent=%s limit_percent=%s\n' \
    "$service" "$label" "$first" "$last" "$growth" "$limit" | tee -a "$summary"
  awk -v growth="$growth" -v limit="$limit" 'BEGIN { exit !(growth <= limit) }'
}

for container in "$app_container" "$realtime_container"; do
  docker inspect "$container" >/dev/null
  [[ "$(docker inspect --format '{{.State.Health.Status}}' "$container")" == "healthy" ]]
done

start_epoch=$(date +%s)
deadline=$((start_epoch + duration_seconds))
next_sample=$start_epoch

while :; do
  now=$(date +%s)
  if ((now >= next_sample)); then
    sample_container app "$app_container"
    sample_container realtime "$realtime_container"
    next_sample=$((next_sample + sample_seconds))
  fi
  if ((now >= deadline)); then
    break
  fi

  curl --fail --silent --show-error --max-time 5 \
    "$app_url/api/v1/statistics/network" >/dev/null
  curl --fail --silent --show-error --max-time 5 \
    "$app_url/api/v1/announcements" >/dev/null
  sleep 10
done

sample_container app "$app_container"
sample_container realtime "$realtime_container"

: >"$summary"
assert_growth app rss_kib 3 10
assert_growth realtime rss_kib 3 10
assert_growth app fd_count 4 5
assert_growth realtime fd_count 4 5
assert_growth app listeners 7 5
assert_growth realtime listeners 7 5

for container in "$app_container" "$realtime_container"; do
  printf '%s_health=%s\n' \
    "$container" \
    "$(docker inspect --format '{{.State.Health.Status}}' "$container")" \
    | tee -a "$summary"
done

chmod 0600 "$samples" "$summary"
sha256sum "$samples" "$summary" >"$artifact_dir/SHA256SUMS"
chmod 0600 "$artifact_dir/SHA256SUMS"
printf 'resource_soak=passed duration_seconds=%s artifacts=%s\n' \
  "$duration_seconds" "$artifact_dir"
