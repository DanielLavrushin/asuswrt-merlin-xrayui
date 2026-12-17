#!/bin/sh

TRAFFIC_LOCKFILE="/tmp/xrayui_traffic.lock"
TRAFFIC_RUN_FILE="/tmp/xrayui_traffic.run"

TRAFFIC_MERGE='
  def own: startswith("sys:") | not;
  def totals:
    {inbound, outbound, user}
    | map_values((. // {}) | with_entries(select(.key | own) | .value |= [(.uplink // 0), (.downlink // 0)]));
  def grown($before): if . >= $before then . - $before else . end;
  def growth($before):
    with_entries(
      .key as $kind
      | .value |= with_entries(
          ($before[$kind][.key] // [0, 0]) as $b
          | .value |= [(.[0] | grown($b[0])), (.[1] | grown($b[1]))]
          | select(.value != [0, 0])
        )
    );
  def add($delta):
    reduce ($delta | to_entries[]) as $kind (.;
      reduce ($kind.value | to_entries[]) as $item (.;
        .[$kind.key][$item.key] |= [((.[0] // 0) + $item.value[0]), ((.[1] // 0) + $item.value[1])]));
  def newest($count): to_entries | sort_by(.key) | .[-$count:] | from_entries;

  (($old | fromjson? | objects) // {}) as $file
  | (($vars[0].stats | objects | totals) // null) as $now
  | (if $file.last.run == $run then ($file.last.totals // {}) else {} end) as $before
  | (if $now then $now | growth($before) else {} end) as $delta
  | $hour[0:10] as $day
  | {
      v: 1,
      hour: $hour,
      last: (if $now then {run: $run, totals: ($before * $now)} else $file.last end),
      hours: (($file.hours // {}) | .[$hour] = ((.[$hour] // {}) | add($delta)) | newest(24)),
      days: (($file.days // {}) | .[$day] = ((.[$day] // {}) | add($delta)) | newest(90))
    }
'

traffic_collect() {
  load_xrayui_config
  [ "${traffic_stats:-false}" = "true" ] || return 0
  [ "$(nvram get ntp_ready)" = "1" ] || return 0

  (
    if which flock >/dev/null 2>&1; then
      flock "$@" 9 || exit 0
    fi
    traffic_store
  ) 9>"$TRAFFIC_LOCKFILE"
}

traffic_store() {
  local vars="/tmp/xrayui_traffic.tmp.$$"
  local staged="$XRAYUI_TRAFFIC_FILE.tmp.$$"
  local run rc=0

  : >"$vars"
  run=$(cat "$TRAFFIC_RUN_FILE" 2>/dev/null)
  if [ -n "$run" ] && [ "$run" = "$(traffic_run_id "${run%%:*}")" ]; then
    api_fetch_metrics >"$vars" || : >"$vars"
  fi

  [ -f "$XRAYUI_TRAFFIC_FILE" ] || echo '{}' >"$XRAYUI_TRAFFIC_FILE"
  if jq -nc --rawfile old "$XRAYUI_TRAFFIC_FILE" --slurpfile vars "$vars" \
    --arg run "$run" --arg hour "$(date '+%Y-%m-%dT%H')" "$TRAFFIC_MERGE" >"$staged" 2>/dev/null && [ -s "$staged" ]; then
    mv -f "$staged" "$XRAYUI_TRAFFIC_FILE" || rc=1
  else
    log_error "Failed to update traffic statistics."
    rc=1
  fi

  rm -f "$vars" "$staged"
  return "$rc"
}

traffic_run_id() {
  echo "$1:$(awk '{print $22}' "/proc/$1/stat" 2>/dev/null)"
}

traffic_mark_run() {
  rm -f "$TRAFFIC_RUN_FILE"
  [ "${traffic_stats:-false}" = "true" ] || return 0
  jq -e 'any(.routing.rules[]?; .name == "sys:metrics")' "$XRAY_CONFIG_FILE" >/dev/null 2>&1 || return 0
  traffic_run_id "$1" >"$TRAFFIC_RUN_FILE"
}
