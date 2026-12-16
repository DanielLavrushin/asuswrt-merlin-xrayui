#!/bin/sh
HARNESS_DIR=$(cd "$(dirname "$0")" && pwd)
REPO_DIR=$(cd "$HARNESS_DIR/../../.." && pwd)
RS_STATE=$1
shift
LC_ALL=C
export LC_ALL

mkdir -p "$RS_STATE/opt/etc/xray/xrayui" "$RS_STATE/share"
sed -e '/^import /d' -e "s#/opt/#$RS_STATE/opt/#g" "$REPO_DIR/src/backend/api.sh" >"$RS_STATE/api.$$.sh"
. "$RS_STATE/api.$$.sh"

eval "$(sed -n -e '/^version_ge() {/,/^}/p' -e '/^core_inbounds_broken_by_counters() {/,/^}/p' "$REPO_DIR/src/backend/_helper.sh")"
xrayui_core_version() { printf '%s' "${RS_CORE_VERSION:-}"; }

ev() { printf '%s\n' "$*" >>"$RS_STATE/events.log"; }
log_error() { ev "ERROR: $*"; }
log_warn() { ev "WARN: $*"; }
log_info() { ev "INFO: $*"; }
log_debug() { :; }
load_xrayui_config() { :; }
get_xray_daemon_pid() {
    [ -n "${RS_PID:-}" ] || return 1
    echo "$RS_PID"
}
curl() {
    ev "curl $*"
    [ -f "$RS_STATE/vars.json" ] || return 7
    cat "$RS_STATE/vars.json"
}
date() { echo 1790000000; }
sanitize_probe_interval() { echo "${1:-30}"; }
jq_update_file() {
    ev "jq_update_file"
    jq "$2" "$1" >"$RS_STATE/updated.json"
}
xray() {
    ev "xray $*"
    [ -f "$RS_STATE/stats.json" ] || return 1
    cat "$RS_STATE/stats.json"
}

XRAY_CONFIG_FILE="$RS_STATE/opt/etc/xray/config.json"
XRAYUI_CONNECTION_STATUS_FILE="$RS_STATE/share/xray_connection_status.json"
ADDON_SHARE_DIR="$RS_STATE/share"
XRAYUI_CLIENTS_FILE="$RS_STATE/share/clients-online.json"
check_connection=${RS_CHECK_CONNECTION:-true}
clients_check=${RS_CLIENTS_CHECK:-false}
traffic_stats=${RS_TRAFFIC_STATS:-false}
probe_url=${RS_PROBE_URL:-}
probe_interval=${RS_PROBE_INTERVAL:-}

status() {
    api_get_connection_status
    ev "status rc=$?"
}

observatory() {
    api_fetch_observatory >"$RS_STATE/observatory.out"
    ev "observatory rc=$?"
}

required() {
    api_config_required
    ev "required rc=$?"
}

apply() {
    api_apply_configuration
    ev "apply rc=$?"
}

clients() {
    api_get_connected_clients
    ev "clients rc=$?"
}

lose_stats() { mv "$RS_STATE/stats.json" "$RS_STATE/stats.lost"; }
restore_stats() { mv "$RS_STATE/stats.lost" "$RS_STATE/stats.json"; }

for step do
    $step
done
