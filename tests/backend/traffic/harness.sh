#!/bin/sh
HARNESS_DIR=$(cd "$(dirname "$0")" && pwd)
REPO_DIR=$(cd "$HARNESS_DIR/../../.." && pwd)
TR_STATE=$1
shift
LC_ALL=C
RS_REAL_PATH=$PATH
PATH="$REPO_DIR/tests/backend/response/bin:$PATH"
export LC_ALL PATH RS_REAL_PATH

mkdir -p "$TR_STATE/opt/etc/xray/xrayui" "$TR_STATE/share" "$TR_STATE/tmp"
for module in api traffic profile; do
    sed -e '/^import /d' \
        -e "s#/tmp/#$TR_STATE/tmp/#g" \
        -e "s#/opt/#$TR_STATE/opt/#g" \
        -e "s#/proc/#$TR_STATE/proc/#g" \
        "$REPO_DIR/src/backend/$module.sh" >"$TR_STATE/$module.$$.sh"
    . "$TR_STATE/$module.$$.sh"
done

ev() { printf '%s\n' "$*" >>"$TR_STATE/events.log"; }
log_error() { ev "ERROR: $*"; }
log_debug() { :; }
load_xrayui_config() { :; }
nvram() { echo "${TR_NTP:-1}"; }
date() { echo "$hour"; }
curl() {
    ev "curl"
    [ -f "$TR_STATE/$vars_now.json" ] || return 7
    cat "$TR_STATE/$vars_now.json"
}

update_loading_progress() { :; }
reconstruct_payload() { echo '{"profile":"other"}'; }
update_xrayui_config() {
    ev "SET: $1=$2"
    XRAY_CONFIG_FILE="$TR_STATE/opt/etc/xray/$2"
}
generate_xray_config() { :; }
log_warn() { :; }
log_info() { :; }
ln() { :; }
restart() {
    traffic_collect
    ev "restart"
}

XRAY_CONFIG_FILE="$TR_STATE/opt/etc/xray/config.json"
XRAYUI_TRAFFIC_FILE="$TR_STATE/share/xray_traffic.json"
running=""

if [ -n "${TR_BUSY:-}" ]; then
    (
        flock 9
        : >"$TR_STATE/busy"
        sleep "$TR_BUSY"
        ev "other collection done"
    ) 9>"$TRAFFIC_LOCKFILE" &
    while [ ! -f "$TR_STATE/busy" ]; do :; done
fi

for step do
    IFS=, read -r hour pid_now start vars_now started_with <<EOT
$step
EOT
    if [ "$running" != "$pid_now,$start" ]; then
        rm -rf "$TR_STATE/proc"
        running="$pid_now,$start"
        if [ -n "$pid_now" ]; then
            mkdir -p "$TR_STATE/proc/$pid_now"
            echo "$pid_now (xray) S 1 1 1 0 -1 0 0 0 0 0 0 0 0 0 20 0 9 0 $start 0" >"$TR_STATE/proc/$pid_now/stat"
            traffic_stats=${started_with:-true}
            traffic_mark_run "$pid_now"
        fi
    fi
    traffic_stats=${TR_ENABLED:-true}
    ${TR_ACTION:-traffic_collect}
    ev "collect rc=$?"
done
