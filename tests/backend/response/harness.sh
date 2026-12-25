#!/bin/sh
HARNESS_DIR=$(cd "$(dirname "$0")" && pwd)
REPO_DIR=$(cd "$HARNESS_DIR/../../.." && pwd)
RS_STATE=$1
shift
RS_REAL_PATH=$PATH
LC_ALL=C
PATH="$HARNESS_DIR/bin:$PATH"
export RS_STATE RS_REAL_PATH PATH LC_ALL

find() { "$HARNESS_DIR/bin/find" "$@"; }
if find "$RS_STATE" -maxdepth 0 >/dev/null 2>&1; then
    echo "harness: find accepts -maxdepth; refusing to run" >&2
    exit 70
fi
for tool in base64 openssl; do
    if ! which "$tool" >/dev/null 2>&1; then
        eval "$tool() { echo 'sh: $tool: not found' >&2; return 127; }"
    fi
done

mkdir -p "$RS_STATE/tmp" "$RS_STATE/www" "$RS_STATE/share" "$RS_STATE/run" "$RS_STATE/jffs/addons" "$RS_STATE/jffs/xrayui_custom"

rewrite() {
    sed -e '/^import /d' \
        -e "s#/opt/#@RS_STATE@/opt/#g" \
        -e "s#/tmp/#@RS_STATE@/tmp/#g" \
        -e "s#/jffs/#@RS_STATE@/jffs/#g" \
        -e "s#/www/#@RS_STATE@/www/#g" \
        -e "s#/etc/dnsmasq.conf#@RS_STATE@/etc/dnsmasq.conf#g" \
        -e "s#@RS_STATE@#$RS_STATE#g" \
        "$1" >"$RS_STATE/$2.$$.sh"
}
rewrite "${RS_HELPER_SCRIPT:-$REPO_DIR/src/backend/_helper.sh}" helper
rewrite "${RS_RESPONSE_SCRIPT:-$REPO_DIR/src/backend/response.sh}" response
rewrite "${RS_GENOPTS_SCRIPT:-$REPO_DIR/src/backend/general_opts.sh}" general_opts
rewrite "${RS_XRAYUI_SCRIPT:-$REPO_DIR/src/backend/xrayui.sh}" xrayui
rewrite "${RS_GEODATA_SCRIPT:-$REPO_DIR/src/backend/geodata.sh}" geodata
rewrite "${RS_SUBSCRIPTIONS_SCRIPT:-$REPO_DIR/src/backend/subscriptions.sh}" subscriptions
rewrite "${RS_FAILOVER_SCRIPT:-$REPO_DIR/src/backend/failover.sh}" failover
rewrite "${RS_VERSION_SCRIPT:-$REPO_DIR/src/backend/version.sh}" version
rewrite "${RS_CRON_SCRIPT:-$REPO_DIR/src/backend/cron.sh}" cron

. "$RS_STATE/helper.$$.sh"
. "$RS_STATE/version.$$.sh"
. "$RS_STATE/cron.$$.sh"
. "$RS_STATE/response.$$.sh"
. "$RS_STATE/general_opts.$$.sh"
. "$RS_STATE/geodata.$$.sh"
. "$RS_STATE/subscriptions.$$.sh"
. "$RS_STATE/failover.$$.sh"

ev() { printf '%s\n' "$*" >>"$RS_STATE/events.log"; }
log_error() { ev "ERROR: $*"; }
log_warn() { ev "WARN: $*"; }
log_info() { ev "INFO: $*"; }
log_ok() { ev "OK: $*"; }
log_debug() { :; }
update_loading_progress() { ev "PROGRESS: $1|$2"; }
load_xrayui_config() { :; }
get_proc_uptime() { echo 0; }
xray() {
    if [ -n "${RS_XRAY_MISSING:-}" ] || [ -n "${RS_XRAY_UNLOADABLE:-}" ]; then
        echo "sh: xray: not found" >&2
        return 127
    fi
    if [ -n "${RS_XRAY_BROKEN:-}" ]; then
        printf '\n%s\n' "$RS_XRAY_BROKEN" >&2
        return 2
    fi
    echo "Xray ${RS_XRAY_VERSION:-26.3.27} (Xray, Penetrates Everything.) 0000000 (go1.26.0 linux/arm64)"
}
which() {
    if [ "$1" = "xray" ]; then
        [ -n "${RS_XRAY_UNLOADABLE:-}" ] || return 1
        echo "/opt/sbin/xray"
        return 0
    fi
    command which "$@"
}
am_settings_get() { grep "^$1 " "$RS_STATE/jffs/addons/custom_settings.txt" 2>/dev/null | cut -f2- -d' '; }
update_xrayui_config() { ev "SET: $1=$2"; }
logrotate_setup() { :; }
cron_geodata_add() { :; }
cron_subscription_refresh_add() { :; }
cron_subscription_fallback_add() { :; }
cron_ipset_save_add() { :; }
cron_watchdog_add() { :; }
cron_traffic_add() { :; }
traffic_collect() { ev "traffic_collect"; }
with_restart_lock() { "$@"; }
restart_lock_acquire() { :; }
restart_lock_release() { :; }
logs_scribe_integration() { :; }
update_community_geodata() { :; }
restart() { ev "restart"; }
failover_config_lock() { return 0; }
failover_config_unlock() { :; }
backup_xray_config() { :; }
subscription_curl() { cat "$RS_STATE/sub/${1##*/}" 2>/dev/null; }
subscription_local_addresses() { :; }
ip() { [ "$*" = "-o addr show scope global" ] && cat "$RS_STATE/ip_addr" 2>/dev/null; }
if [ -n "${RS_EXT_PRINTF:-}" ]; then
    printf() { "$RS_EXT_PRINTF" "$@"; }
    echo() { "$RS_EXT_ECHO" "$@"; }
fi

ADDON_TAG=xrayui
ADDON_TAG_UPPER=XRAYUI
ADDON_TITLE=XRAYUI
XRAYUI_VERSION=0.70.0
DEFAULT_XRAY_PROFILE_NAME=config.json
ADDON_WEB_DIR="$RS_STATE/www"
ADDON_SHARE_DIR="$RS_STATE/share"
ADDON_LOGS_DIR="$ADDON_SHARE_DIR/logs"
ADDON_USER_SCRIPTS_DIR="$RS_STATE/jffs/xrayui_custom"
UI_RESPONSE_FILE="$ADDON_WEB_DIR/xray-ui-response.json"
XRAYUI_SUBSCRIPTIONS_FILE="$ADDON_SHARE_DIR/xray_subscriptions.json"
XRAY_PIDFILE="$RS_STATE/run/xray.pid"
XRAY_CONFIG_FILE="$RS_STATE/opt/etc/xray/config.json"

respond() {
    initial_response
    ev "initial_response rc=$?"
}

decode() {
    decode_payload "$(cat "$RS_STATE/payload")" >"$RS_STATE/decoded"
    ev "decode_payload rc=$?"
}

tagfiles() {
    get_custom_geodata_tagfiles
    ev "tagfiles rc=$?"
}

sub_link() {
    subscription_b64d "$(cat "$RS_STATE/payload")" >"$RS_STATE/decoded"
    ev "subscription_b64d rc=$?"
}

sub_body() {
    subscription_decode_body "$RS_STATE/payload" "$RS_STATE/decoded"
    ev "subscription_decode_body rc=$?"
}

pool_ops() {
    pool=$(cat "$RS_STATE/pool")
    ev "all: $(failover_filter_candidates "$pool" | grep -c .)"
    ev "filtered: $(subscription_filters="$RS_POOL_FILTER" failover_filter_candidates "$pool" 2>/dev/null | tr '\n' ' ')"
    ev "unmatched: $(subscription_filters='nothing-like-this' failover_filter_candidates "$pool" 2>/dev/null | grep -c .)"
    ev "next: $(failover_order_candidates "$pool" "$(sed -n 401p "$RS_STATE/pool")" "" "" | head -n 1)"
    ev "origin: $(failover_order_candidates "$pool" "$(sed -n 11p "$RS_STATE/pool")" "$(sed -n 301p "$RS_STATE/pool")" "" | head -n 1)"
    failover_pool_has_id "$pool" "$(sed -n 401p "$RS_STATE/pool")"
    ev "has known rc=$?"
    failover_pool_has_id "$pool" "vless://gone@203.0.113.9:443"
    ev "has unknown rc=$?"
    failover_list_has "$pool" "$(sed -n 5p "$RS_STATE/pool")"
    ev "list has rc=$?"
    ev "by label: $(failover_find_replacement "$pool" "vless://gone@203.0.113.9:443#$RS_POOL_LABEL")"
    ev "by address: $(failover_find_replacement "$pool" "$RS_POOL_ADDRESS")"
}

parse_links() {
    while IFS= read -r line; do
        ev "$(subscription_parse_link_to_outbound "$line" | jq -c '.streamSettings | [.network, .security, .tlsSettings.serverName]')"
    done <"$RS_STATE/pool"
}

parse_passwords() {
    while IFS= read -r line; do
        ev "$(subscription_parse_link_to_outbound "$line" | jq -r '.settings.servers[0].password')"
    done <"$RS_STATE/pool"
}

pool_hostports() {
    pool=$(cat "$RS_STATE/pool")
    active=$(sed -n 1p "$RS_STATE/pool")
    while IFS= read -r line; do
        ev "hostport: $(failover_link_hostport "$line")"
    done <"$RS_STATE/pool"
    ev "order: $(failover_order_candidates "$pool" "$active" "" "$(failover_link_hostport "$active")" | tr '\n' ' ')"
    ev "by address: $(failover_find_replacement "$pool" "$RS_POOL_ADDRESS")"
}

parse_settings() {
    while IFS= read -r line; do
        ev "$(subscription_parse_link_to_outbound "$line" | jq -c '.settings')"
    done <"$RS_STATE/pool"
}

migrate_outbounds() {
    rewrite "${RS_CONFIG_SCRIPT:-$REPO_DIR/src/backend/config.sh}" config
    (
        . "$RS_STATE/config.$$.sh"
        backup_xray_config() { ev "backup"; }
        migrate_config_for_core
        ev "migrate rc=$?"
        migrate_config_for_core
        ev "migrate again rc=$?"
        [ ! -f "$XRAY_CONFIG_FILE.reverse" ] || ev "reverse copy: $(jq -c .reverse "$XRAY_CONFIG_FILE.reverse")"
    )
}

restore_reverse() {
    rewrite "${RS_CONFIG_SCRIPT:-$REPO_DIR/src/backend/config.sh}" config
    (
        . "$RS_STATE/config.$$.sh"
        restore_reverse_section
        ev "restore rc=$?"
        restore_reverse_section
        ev "restore again rc=$?"
        ev "copies: $(cd "$RS_STATE/opt/etc/xray" && echo config.json.*)"
    )
}

delete_profile() {
    rewrite "${RS_PROFILE_SCRIPT:-$REPO_DIR/src/backend/profile.sh}" profile
    (
        . "$RS_STATE/profile.$$.sh"
        reconstruct_payload() { echo '{"profile":"second"}'; }
        delete_config_profile
        ev "files: $(cd "$RS_STATE/opt/etc/xray" && echo *)"
    )
}

test_dispatch() {
    load_xrayui_config() { XRAY_CONFIG_FILE="$RS_STATE/opt/etc/xray/second.json"; }
    migrate_config_for_core() { ev "migrate ${XRAY_CONFIG_FILE##*/}"; }
    test_xray_config() { ev "test ${XRAY_CONFIG_FILE##*/}"; }
    api_ensure_configuration() { ev "api ${XRAY_CONFIG_FILE##*/}"; }
    restart_lock_try() {
        ev "lock"
        return "${RS_LOCK_RC:-0}"
    }
    restart_lock_release() { ev "unlock"; }
    (
        set -- service_event testconfig
        . "$RS_STATE/xrayui.$$.sh"
    )
}

update_file() {
    jq_update_file "$XRAY_CONFIG_FILE" "$RS_FILTER"
    ev "jq_update_file rc=$?"
    ev "files: $(ls -A "${XRAY_CONFIG_FILE%/*}" | tr '\n' ' ')"
}

geodata_save() {
    geodata_recompile_all() { ev "recompile_all"; }
    geodata_recompile
    ev "geodata_recompile rc=$?"
}

subs() {
    process_subscriptions "$XRAY_CONFIG_FILE"
    ev "process_subscriptions rc=$?"
}

apply() {
    (apply_config)
    ev "apply_config rc=$?"
}

sweep() {
    sweep_stale_staging
    ev "sweep rc=$?"
    ev "staging: $(ls "$XRAYUI_STAGING_DIR" | tr '\n' ' ')"
}

clear_loading() {
    sleep() {
        ev "sleep $1"
        if [ "$1" = 5 ] && [ -n "${RS_NEXT_LOADING:-}" ]; then
            printf '%s' "$RS_NEXT_LOADING" >"$UI_RESPONSE_FILE"
        fi
        return 0
    }
    remove_loading_progress
    ev "remove_loading_progress rc=$?"
    unset -f sleep
}

save_general() {
    if [ -n "${RS_APPLY_RC:-}" ]; then
        apply_general_options() {
            ev "apply_general_options"
            return "$RS_APPLY_RC"
        }
    fi
    (
        set -- service_event configuration applygeneraloptions
        . "$RS_STATE/xrayui.$$.sh"
    )
    ev "dispatch rc=$?"
}

allow_insecure() {
    if core_supports_allow_insecure; then
        ev "allowInsecure=yes"
    else
        ev "allowInsecure=no"
    fi
}

core_switch() {
    ADDON_TMP_DIR="$ADDON_SHARE_DIR/tmp"
    mkdir -p "$RS_STATE/opt/sbin"
    echo "old-core" >"$RS_STATE/opt/sbin/xray"
    [ "${RS_SW_RUNNING:-yes}" = "yes" ] && : >"$RS_STATE/running"
    uname() { echo aarch64; }
    github_proxy_url() { echo "$1"; }
    curl() {
        case "$*" in
        *" -o "*)
            [ "${RS_SW_DOWNLOAD:-ok}" = "ok" ] || return 22
            echo "zip" >"$4"
            ;;
        *assets) echo '[{"name":"Xray-linux-arm64-v8a.zip","browser_download_url":"https://dl.example/xray.zip"}]' ;;
        *) echo '{"assets_url":"https://api.example/assets"}' ;;
        esac
    }
    unzip() {
        mkdir -p "$4"
        if [ "${RS_SW_BINARY:-ok}" = "ok" ]; then
            printf '#!/bin/sh\necho "Xray 26.7.28 (Xray, Penetrates Everything.)"\n' >"$4/xray"
        else
            printf '#!/bin/sh\nexit 2\n' >"$4/xray"
        fi
        : >"$4/geosite.dat"
        : >"$4/geoip.dat"
    }
    get_xray_daemon_pid() { [ -f "$RS_STATE/running" ] && echo 4242; }
    stop() {
        ev "stop"
        rm -f "$RS_STATE/running"
    }
    start() {
        ev "start"
        [ "${RS_SW_STARTS:-yes}" = "yes" ] && : >"$RS_STATE/running"
    }
    dnsmasq_restart() { ev "dnsmasq_restart"; }
    switch_xray_version "v26.7.28"
    ev "switch rc=$?"
    ev "sbin: $(ls "$RS_STATE/opt/sbin" | tr '\n' ' ')"
    ev "core: $(head -n 2 "$RS_STATE/opt/sbin/xray" | tail -n 1)"
    ev "tmp: $(ls "$ADDON_TMP_DIR" | tr '\n' ' ')"
}

switch_dispatch() {
    switch_xray_version() { return "$RS_SW_RC"; }
    (
        set -- service_event configuration xrayversionswitch
        . "$RS_STATE/xrayui.$$.sh"
    )
    ev "dispatch rc=$?"
}

daemon_ids() {
    while IFS= read -r line; do
        if is_xray_daemon_cmdline "$line"; then
            ev "daemon: $line"
        else
            ev "helper: $line"
        fi
    done <"$RS_STATE/cmdlines"
}

stop_xray() {
    rewrite "${RS_CONTROL_SCRIPT:-$REPO_DIR/src/backend/control.sh}" control
    (
        . "$RS_STATE/control.$$.sh"
        get_xray_daemon_pids() { cat "$RS_STATE/procs" 2>/dev/null; }
        get_xray_daemon_pid() { get_xray_daemon_pids | head -n 1 | grep .; }
        kill_xray_daemon() {
            ev "kill $1 pidfile=$([ -f "$XRAY_PIDFILE" ] && echo present || echo gone)"
            case "$1:${RS_STOP_ON:-TERM}" in
            -TERM:TERM | -9:TERM | -9:KILL) : >"$RS_STATE/procs" ;;
            esac
        }
        sleep() { :; }
        cleanup_firewall() { ev "cleanup_firewall"; }
        cleanup_stale_asdfiles() { :; }
        stop
        ev "stop rc=$?"
        ev "pidfile $([ -f "$XRAY_PIDFILE" ] && echo present || echo gone)"
    )
}

stop_dispatch() {
    stop() {
        ev "stop"
        return "${RS_STOP_RC:-0}"
    }
    (
        set -- service_event serverstatus stop
        . "$RS_STATE/xrayui.$$.sh"
    )
    ev "dispatch rc=$?"
}

apply_outbound() {
    get_xray_daemon_pid() { [ -f "$XRAY_PIDFILE" ] && [ ! -f "$RS_STATE/crashed" ] && echo 4242; }
    api_swap_outbound() {
        ev "swap $1"
        case "${RS_SWAP:-ok}" in
        ok) return 0 ;;
        stopped) rm -f "$XRAY_PIDFILE" ;;
        esac
        return 1
    }
    case "${RS_RESTART:-}" in
    stopped) restart() {
        ev "restart"
        rm -f "$XRAY_PIDFILE"
    } ;;
    crashed) restart() {
        ev "restart"
        : >"$RS_STATE/crashed"
    } ;;
    esac
    failover_apply_outbound p '{"tag":"p","protocol":"vless","subPool":{"enabled":true,"active":"new"}}' "$(failover_read_outbound p)"
    ev "apply rc=$?"
    ev "active $(jq -r '.outbounds[0].subPool.active' "$XRAY_CONFIG_FILE")"
}

switch_next() {
    get_xray_daemon_pid() { [ -f "$XRAY_PIDFILE" ] && echo 4242; }
    api_swap_outbound() {
        ev "swap $1"
        return 0
    }
    failover_validate_outbound() { return 0; }
    failover_tcp_precheck() { return 0; }
    FAILOVER_STATE='{"p":{"consecutive_failures":3,"verified":true}}'
    failover_switch_next p
    ev "switch rc=$?"
    ev "state $(failover_state_jq -c '.p | {failed: ((.failed // {}) | keys), verified, consecutive_failures, switches: ((.switch_times // []) | length)}')"
    ev "active $(jq -r '.outbounds[0].subPool.active' "$XRAY_CONFIG_FILE")"
}

for step do
    $step
done
