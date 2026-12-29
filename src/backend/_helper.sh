#!/bin/sh
# shellcheck disable=SC2034  # codacy:Unused variables

# ANSI color codes (only used if stdout is a terminal)
CDBG='\033[0;90m'  # gray
CERR='\033[0;31m'  # red
CWARN='\033[0;33m' # yellow
CINFO='\033[0;36m' # cyan
CSUC='\033[0;32m'  # green
CLOG='\033[0;37m'  # white
CRESET='\033[0m'
LOG_FACILITY='user'

if [ -t 1 ]; then
    USE_COLOR=1
else
    USE_COLOR=0
fi

printlog() {
    level=$1
    shift
    msg=$*

    # Map LEVEL → syslog priority & console color
    case "$level" in
    ALERT | CRIT)
        priority='crit'
        color=$CERR
        ;;
    ERROR)
        priority='err'
        color=$CERR
        ;;
    WARN | WARNING)
        priority='warning'
        color=$CWARN
        ;;
    NOTICE)
        priority='notice'
        color=$CINFO
        ;;

    LOG)
        priority='info'
        color=$CLOG
        ;;
    INFO)
        priority='info'
        color=$CINFO
        ;;
    DEBUG)
        priority='debug'
        color=$CDBG
        ;;
    SUCCESS | OK)
        priority='info'
        color=$CSUC
        ;;
    *)
        priority='info'
        color=$CINFO
        ;;
    esac

    logger -t "XRAYUI" -p "${LOG_FACILITY}.${priority}" -- "$msg"

    if [ "$ADDON_DEBUG" = "false" ] && [ "$level" = "DEBUG" ]; then
        return
    fi

    if [ "$USE_COLOR" -eq 1 ]; then
        printf '%b%s%b\n' "$color" "$msg" "$CRESET"
    else
        printf '%s\n' "$msg"
    fi
}

log_alert() { printlog ALERT "$@"; }
log_crit() { printlog CRIT "$@"; }
log_error() { printlog ERROR "$@"; }
log_warn() { printlog WARN "$@"; }
log_notice() { printlog NOTICE "$@"; }
log_info() { printlog INFO "$@"; }
log_log() { printlog LOG "$@"; }
log_ok() { printlog OK "$@"; }
log_debug() { printlog DEBUG "$@"; }

log_info_box() {
    log_box "$1" "$CINFO"
}

log_warn_box() {
    log_box "$1" "$CWARN"
}

log_error_box() {
    log_box "$1" "$CERR"
}

log_box() {
    msg="$1"
    padding=2
    len=$(printf '%s' "$msg" | wc -c)
    width=$((len + padding * 2))
    color="${2:-$CSUC}"

    border=''
    i=0
    while [ "$i" -lt "$width" ]; do
        border="${border}═"
        i=$((i + 1))
    done

    printf '%b╔%s╗\n' "$color" "$border"
    printf '%b║%*s║\n' "$color" "$width" ''
    printf '%b║%*s%s%*s║\n' "$color" "$padding" '' "$msg" "$padding" ''
    printf '%b║%*s║\n' "$color" "$width" ''
    printf '%b╚%s╝%b\n' "$color" "$border" "$CRESET"
}

# PATH puts /opt/sbin first, so a bare `modprobe` resolves to Entware's kmod,
# which can fail to load firmware modules. Prefer the firmware's own modprobe.
kmod_load() {
    if [ -x /sbin/modprobe ]; then
        /sbin/modprobe "$@"
    else
        modprobe "$@"
    fi
}

# Read /proc/modules directly instead of `lsmod`, which has the same PATH issue.
kmod_is_loaded() {
    grep -q "^$1 " /proc/modules 2>/dev/null
}

get_proc() {
    local proc_name="$1"
    echo $(/bin/pidof "$proc_name" 2>/dev/null | awk '{print $NF}')
}

is_xray_daemon_cmdline() {
    local args
    case "${1%% *}" in
    xray | */xray) ;;
    *) return 1 ;;
    esac
    case "$1" in
    *" "*) args="${1#* }" ;;
    *) args="" ;;
    esac
    case " $args " in
    *" -test "* | *" --test "* | *" -test="* | *" --test="* | *" -dump "* | *" --dump "* | *" -dump="* | *" --dump="* | *" -version "* | *" --version "* | *" -h "* | *" -help "* | *" --help "*) return 1 ;;
    esac
    case "${args%% *}" in
    "" | run | -*) return 0 ;;
    esac
    return 1
}

is_xray_daemon_pid() {
    [ -n "$1" ] || return 1
    [ -r "/proc/$1/cmdline" ] || return 1
    is_xray_daemon_cmdline "$(tr '\0' ' ' <"/proc/$1/cmdline" 2>/dev/null)"
}

get_xray_daemon_pids() {
    local pid
    for pid in $(/bin/pidof xray 2>/dev/null); do
        if is_xray_daemon_pid "$pid"; then
            echo "$pid"
        fi
    done
}

get_xray_daemon_pid() {
    local pid
    if [ -f "$XRAY_PIDFILE" ]; then
        pid=$(cat "$XRAY_PIDFILE" 2>/dev/null)
        if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null && is_xray_daemon_pid "$pid"; then
            echo "$pid"
            return 0
        fi
    fi

    pid=$(get_xray_daemon_pids | head -n 1)
    [ -n "$pid" ] || return 1
    echo "$pid"
}

kill_xray_daemon() {
    local sig="${1:--TERM}"
    local pid
    for pid in $(get_xray_daemon_pids); do
        log_debug "Sending $sig to Xray daemon (PID: $pid)."
        kill "$sig" "$pid" 2>/dev/null
    done
}

get_proc_uptime() {
    local pid
    if [ "$1" = "xray" ]; then
        pid=$(get_xray_daemon_pid)
    else
        pid=$(pidof "$1")
    fi

    if [ -z "$pid" ] || [ ! -f "/proc/$pid/stat" ]; then
        echo 0
        return
    fi

    local uptime_s=$(cut -d. -f1 /proc/uptime)
    local localstart_time_jiffies=$(awk '{print $22}' /proc/$pid/stat)

    local jiffies_per_sec=100

    local process_start_s=$((localstart_time_jiffies / jiffies_per_sec))

    local proc_uptime=$((uptime_s - process_start_s))
    echo $proc_uptime
}

sanitize_probe_interval() {
    local v="${1:-30}"
    case "$v" in
    '' | *[!0-9]*) v=30 ;;
    esac
    while [ "${#v}" -gt 1 ] && [ "${v#0}" != "$v" ]; do v="${v#0}"; done
    if [ "$v" -lt 5 ]; then
        v=5
    elif [ "$v" -gt 3600 ]; then
        v=3600
    fi
    echo "$v"
}

get_webui_page() {
    ADDON_USER_PAGE="none"
    local max_user_page=0
    local used_pages=""

    for page in /www/user/user*.asp; do
        if [ -f "$page" ]; then
            if grep -q "page:$ADDON_TAG" "$page"; then
                ADDON_USER_PAGE=$(basename "$page")
                log_ok "Found existing $ADDON_TAG_UPPER page: $ADDON_USER_PAGE"
                return
            fi

            user_number=$(echo "$page" | sed -E 's/.*user([0-9]+)\.asp$/\1/')
            used_pages="$used_pages $user_number"

            if [ "$user_number" -gt "$max_user_page" ]; then
                max_user_page="$user_number"
            fi
        fi
    done

    if [ "$ADDON_USER_PAGE" != "none" ]; then
        log_ok "Found existing $ADDON_TAG_UPPER page: $ADDON_USER_PAGE"
        return
    fi

    if [ "$1" = "true" ]; then
        i=1
        while true; do
            if ! echo "$used_pages" | grep -qw "$i"; then
                ADDON_USER_PAGE="user$i.asp"
                log_ok "Assigning new $ADDON_TAG_UPPER page: $ADDON_USER_PAGE"
                return
            fi
            i=$((i + 1))
        done
    fi
}

am_settings_del() {
    local key="$1"
    custom_settings_drop "/$key/d"
}

custom_settings_drop() {
    local settings=/jffs/addons/custom_settings.txt
    local staged="/tmp/custom_settings.$$"
    local tmp="$settings.$$"
    if sed "$1" "$settings" >"$staged" && cat "$staged" >"$tmp" && mv -f "$tmp" "$settings"; then
        rm -f "$staged"
        return 0
    fi
    rm -f "$staged" "$tmp"
    return 1
}

remove_json_comments() {
    local tempconfig="/tmp/xray-config-clean.json"
    sed 's/\/\/.*//' "$XRAY_CONFIG_FILE" >$tempconfig
    echo $tempconfig
}

XRAYUI_STAGING_DIR="/tmp/xrayui-staging"

reconstruct_payload() {

    local session
    session=$(am_settings_get xray_staged_session)

    if [ -n "$session" ]; then
        reconstruct_staged_payload "$session"
        return
    fi

    local idx=0
    local chunk
    local payload=""
    while :; do
        chunk=$(am_settings_get xray_payload$idx)
        if [ -z "$chunk" ]; then
            break
        fi
        payload="$payload$chunk"
        idx=$((idx + 1))
    done

    cleanup_payload

    decode_payload "$payload"

}

b64_decode() {
    if which base64 >/dev/null 2>&1; then
        base64 -d 2>/dev/null
    else
        tr -d '\r\n' | openssl base64 -d -A 2>/dev/null
    fi
}

decode_payload() {
    local raw="$1"
    case "$raw" in
        gz:*)
            local decoded
            decoded=$(
                b64_decode <<EOF | gunzip 2>/dev/null
${raw#gz:}
EOF
            )
            if [ -z "${decoded:+1}" ]; then
                log_error "decode_payload: failed to decompress gz: payload (base64/gunzip pipeline failed or produced empty output)" >&2
                return 1
            fi
            cat <<EOF
$decoded
EOF
            ;;
        *)
            cat <<EOF
$raw
EOF
            ;;
    esac
}

reconstruct_staged_payload() {
    # NOTE: this function is called via $(...) substitution; ALL log output MUST go to stderr,
    # otherwise it gets captured as part of the returned payload and corrupts the assembled JSON.
    local session="$1"
    local safe_session
    safe_session=$(printf '%s' "$session" | tr -cd 'A-Za-z0-9_-' | cut -c1-64)

    if [ -z "$safe_session" ] || [ "$safe_session" != "$session" ]; then
        log_error "Invalid staged session id: '$session'" >&2
        cleanup_staged_marker >&2
        return 1
    fi

    local dir="$XRAYUI_STAGING_DIR/$safe_session"
    if [ ! -d "$dir" ]; then
        log_error "Staged session directory missing: $dir" >&2
        cleanup_staged_marker >&2
        return 1
    fi

    local total
    total=$(cat "$dir/total" 2>/dev/null)
    if [ -z "$total" ] || ! [ "$total" -gt 0 ] 2>/dev/null; then
        log_error "Staged session $safe_session has invalid total: '$total'" >&2
        cleanup_staging "$safe_session" >&2
        cleanup_staged_marker >&2
        return 1
    fi

    local tmp_assembly="/tmp/xrayui-staged-assembly.$$"
    : >"$tmp_assembly"

    local idx=0
    while [ "$idx" -lt "$total" ]; do
        local chunk_file="$dir/chunk-$idx"
        if [ ! -f "$chunk_file" ]; then
            log_error "Staged chunk $idx of $total missing for session $safe_session" >&2
            rm -f "$tmp_assembly"
            cleanup_staging "$safe_session" >&2
            cleanup_staged_marker >&2
            return 1
        fi
        cat "$chunk_file" >>"$tmp_assembly"
        idx=$((idx + 1))
    done

    local assembled_size
    assembled_size=$(wc -c <"$tmp_assembly" 2>/dev/null)
    log_info "reconstruct_staged_payload: session $safe_session, $total chunks → $assembled_size bytes assembled" >&2

    cleanup_staging "$safe_session" >&2
    cleanup_staged_marker >&2
    cleanup_payload >&2

    local assembled
    assembled=$(cat "$tmp_assembly")
    rm -f "$tmp_assembly"
    decode_payload "$assembled"
}

cleanup_payload() {
    grep -q '^xray_payload' /jffs/addons/custom_settings.txt 2>/dev/null || return 0
    custom_settings_drop '/^xray_payload/d'
}

cleanup_staged_marker() {
    grep -qE '^xray_stag(ed_session|e_)' /jffs/addons/custom_settings.txt 2>/dev/null || return 0
    custom_settings_drop '/^xray_staged_session/d;/^xray_stage_/d'
}

cleanup_staging() {
    local session="$1"
    if [ -n "$session" ]; then
        rm -rf "$XRAYUI_STAGING_DIR/$session"
    fi
    sweep_stale_staging
}

sweep_stale_staging() {
    [ -d "$XRAYUI_STAGING_DIR" ] || return 0
    local now d mtime
    now=$(date +%s)
    for d in "$XRAYUI_STAGING_DIR"/*; do
        [ -d "$d" ] || continue
        mtime=$(date -r "$d" +%s 2>/dev/null) || continue
        [ $((now - mtime)) -gt 300 ] && rm -rf "$d"
    done
    return 0
}

stage_chunk() {
    local session
    local index
    local total
    local data

    session=$(am_settings_get xray_stage_session)
    index=$(am_settings_get xray_stage_index)
    total=$(am_settings_get xray_stage_total)
    data=$(am_settings_get xray_stage_data)

    local safe_session
    safe_session=$(printf '%s' "$session" | tr -cd 'A-Za-z0-9_-' | cut -c1-64)

    if [ -z "$safe_session" ] || [ "$safe_session" != "$session" ]; then
        log_error "stage_chunk: invalid session id: '$session'"
        cleanup_staged_marker
        return 1
    fi

    if ! [ "$index" -ge 0 ] 2>/dev/null || ! [ "$total" -gt 0 ] 2>/dev/null; then
        log_error "stage_chunk: invalid index/total ($index/$total) for session $safe_session"
        cleanup_staged_marker
        return 1
    fi

    if [ "$index" -ge "$total" ]; then
        log_error "stage_chunk: index $index out of range (total $total)"
        cleanup_staged_marker
        return 1
    fi

    mkdir -p "$XRAYUI_STAGING_DIR/$safe_session"
    chmod 700 "$XRAYUI_STAGING_DIR" "$XRAYUI_STAGING_DIR/$safe_session" 2>/dev/null

    echo "$total" >"$XRAYUI_STAGING_DIR/$safe_session/total"
    printf '%s' "$data" >"$XRAYUI_STAGING_DIR/$safe_session/chunk-$index"

    local stored_size
    stored_size=$(wc -c <"$XRAYUI_STAGING_DIR/$safe_session/chunk-$index" 2>/dev/null)
    log_info "stage_chunk: stored chunk $index/$total ($stored_size bytes) for session $safe_session"

    cleanup_staged_marker

    sweep_stale_staging

    return 0
}

load_ui_response() {

    if [ ! -f "$UI_RESPONSE_FILE" ]; then
        log_ok "Creating $ADDON_TITLE response file: $UI_RESPONSE_FILE"
        echo '{}' >"$UI_RESPONSE_FILE"
        chmod 600 "$UI_RESPONSE_FILE"
    fi

    UI_RESPONSE=$(cat "$UI_RESPONSE_FILE")
    if [ -z "$UI_RESPONSE" ] || ! echo "$UI_RESPONSE" | jq empty 2>/dev/null; then
        log_warn "Response file is empty or contains invalid JSON, resetting to {}"
        UI_RESPONSE="{}"
        echo '{}' >"$UI_RESPONSE_FILE"
    fi
}

save_ui_response() {

    log_debug "Saving UI response to $UI_RESPONSE_FILE"

    if [ -z "$UI_RESPONSE" ]; then
        log_error "UI_RESPONSE is empty, refusing to overwrite $UI_RESPONSE_FILE"
        return 1
    fi

    if ! echo "$UI_RESPONSE" >"$UI_RESPONSE_FILE"; then
        log_error "Failed to save UI response to $UI_RESPONSE_FILE"
        clear_lock
        return 1
    fi

}

test_xray_config() {
    log_info "Testing Xray configuration..."
    update_loading_progress "Testing Xray configuration..."

    load_xrayui_config
    local skip_test="${skip_test:-false}"

    if [ "$skip_test" = "true" ]; then
        log_info "Skipping Xray configuration test as per user settings."
        return
    fi

    local output extra_cfg=""

    if api_config_required; then
        [ -f "$(api_get_current_config)" ] && extra_cfg="-c $(api_get_current_config)"
    fi

    if ! output=$(xray -c $XRAY_CONFIG_FILE $extra_cfg -test 2>&1); then
        message=$(echo "$output" | sed -n '/> infra\/conf:/ {s/.*> infra\/conf: //p}')
        if [ -z "$message" ]; then
            message="$output"
        fi
        message=$(echo "$message" | sed 's/"/\\"/g')
    else
        message="Config file appears to be fine, but the XRAY service has not started. Try to restart/reconnect it."
    fi

    log_info "Xray config test result: $output"

    load_ui_response

    local json_content
    json_content=$(jq --arg msg "$message" '.xray.test = $msg' "$UI_RESPONSE_FILE" 2>/dev/null)
    if [ -z "$json_content" ]; then
        log_warn "Failed to update test result in response file."
        return 1
    fi
    echo "$json_content" >"/tmp/xray-response.$$.tmp" && mv -f "/tmp/xray-response.$$.tmp" "$UI_RESPONSE_FILE"
}

update_loading_progress() {
    local message=$1
    local progress=$2

    if [ ! -d "$ADDON_WEB_DIR" ]; then
        return
    fi

    load_ui_response

    local json_content
    if [ -f "$UI_RESPONSE_FILE" ]; then
        json_content=$(cat "$UI_RESPONSE_FILE")
    else
        json_content="{}"
    fi

    if [ -n "$progress" ]; then
        json_content=$(echo "$json_content" | jq --argjson progress "$progress" --arg message "$message" '
            .loading.message = $message |
            .loading.progress = $progress
        ')
    else
        json_content=$(echo "$json_content" | jq --arg message "$message" '
            .loading.message = $message
        ')
    fi

    if [ -z "$json_content" ]; then
        log_warn "Failed to update loading progress in response file."
        return 1
    fi

    echo "$json_content" >"/tmp/xray-response.$$.tmp" && mv -f "/tmp/xray-response.$$.tmp" "$UI_RESPONSE_FILE"

    if [ "$progress" = "100" ]; then
        /jffs/scripts/xrayui service_event cleanloadingprogress >/dev/null 2>&1 &
    fi

}

remove_loading_progress() {

    log_info "Removing loading progress..."
    if [ ! -d "$ADDON_WEB_DIR" ]; then
        return
    fi

    sleep 1
    local message
    message=$(jq -r '.loading.message // empty' "$UI_RESPONSE_FILE" 2>/dev/null)
    case "$message" in
    Error*) sleep 5 ;;
    *) message="" ;;
    esac
    load_ui_response

    local json_content=$(cat "$UI_RESPONSE_FILE")

    json_content=$(echo "$json_content" | jq --arg m "$message" 'if $m == "" or .loading.message == $m then del(.loading) else . end' 2>/dev/null)

    if [ -z "$json_content" ]; then
        log_warn "Failed to remove loading progress from response file."
        return 1
    fi

    echo "$json_content" >"/tmp/xray-response.$$.tmp" && mv -f "/tmp/xray-response.$$.tmp" "$UI_RESPONSE_FILE"
}

fixme() {
    log_info "Attempting to fix XRAY UI issues..."

    local jffs_usage=$(df /jffs 2>/dev/null | awk 'NR==2 {print $5}' | tr -d '%')
    if [ -n "$jffs_usage" ] && [ "$jffs_usage" -gt 90 ]; then
        log_warn "/jffs is ${jffs_usage}% full! Listing large files:"
        du -ak /jffs 2>/dev/null | sort -nr | while read -r size path; do
            [ "$size" -gt 100 ] || break
            [ -f "$path" ] && printf '%6s KB  %s\n' "$size" "$path"
        done | head -20
        log_warn "Consider removing old backups or logs before proceeding."
    fi

    log_info "Removing XRAY broken payload settings..."
    if grep -qE '^xray_(payload|staged_session|stage_)' /jffs/addons/custom_settings.txt 2>/dev/null; then
        custom_settings_drop '/^xray_payload/d;/^xray_staged_session/d;/^xray_stage_/d' || log_warn "Failed to remove broken payload settings"
    else
        log_info "No broken payload settings found."
    fi

    log_info "Removing file $UI_RESPONSE_FILE..."
    rm -f "$UI_RESPONSE_FILE" || log_warn "Failed to remove $UI_RESPONSE_FILE"

    cleanup_stale_asdfiles

    log_ok "Done with fixme function."
}

urldecode() {
    local data
    data=$(printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/%\([0-9A-Fa-f][0-9A-Fa-f]\)/\\x\1/g')
    printf '%b' "$data"
}

jq_update_file() {
    local file="$1"
    local target
    shift
    if [ -L "$file" ] && target=$(readlink -f "$file") && [ -n "$target" ]; then
        file="$target"
    fi
    local tmp="$file.tmp.$$"
    if jq "$@" "$file" >"$tmp" 2>"$tmp.err" &&
        jq -n -e '[inputs] | length == 1 and (.[0] | type == "object")' "$tmp" >/dev/null 2>&1 &&
        mv -f "$tmp" "$file"; then
        rm -f "$tmp.err"
        return 0
    fi
    log_debug "jq_update_file: $file was left unchanged: $(head -c 300 "$tmp.err" 2>/dev/null)"
    rm -f "$tmp" "$tmp.err"
    return 1
}

xrayui_core_probe() {
    [ -n "$XRAYUI_CORE_VER_CACHE" ] && return 0
    local out rc bin
    XRAYUI_CORE_ERR=""
    out=$(xray version 2>&1)
    rc=$?
    XRAYUI_CORE_VER_CACHE=$(printf '%s\n' "$out" | grep -E '^Xray [0-9]+\.[0-9]+\.[0-9]+' | head -n 1 | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -n 1)
    [ -n "$XRAYUI_CORE_VER_CACHE" ] && return 0
    XRAYUI_CORE_VER_CACHE="-"
    if [ "$rc" -eq 127 ]; then
        bin=$(which xray 2>/dev/null)
        if [ -z "$bin" ]; then
            XRAYUI_CORE_ERR="not installed"
        else
            XRAYUI_CORE_ERR="$bin cannot be executed (missing loader or interpreter)"
        fi
        return 0
    fi
    XRAYUI_CORE_ERR=$(printf '%s\n' "$out" | sed '/^[[:space:]]*$/d' | head -n 1 | cut -c1-200 | tr -d '<')
    case "$XRAYUI_CORE_ERR" in
    *": line "[01]": syntax error"*) XRAYUI_CORE_ERR="exec format error: the binary is not built for this router's CPU" ;;
    esac
    XRAYUI_CORE_ERR="${XRAYUI_CORE_ERR:-no version output, exit code $rc}"
}

xrayui_core_forget() {
    XRAYUI_CORE_VER_CACHE=""
    XRAYUI_CORE_ERR=""
}

xrayui_core_version() {
    xrayui_core_probe
    [ "$XRAYUI_CORE_VER_CACHE" = "-" ] || printf '%s' "$XRAYUI_CORE_VER_CACHE"
}

version_ge() {
    awk -v a="$1" -v b="$2" 'BEGIN {
        split(a, x, "."); split(b, y, ".")
        for (i = 1; i <= 3; i++) if (x[i] + 0 != y[i] + 0) exit (x[i] + 0 < y[i] + 0)
    }'
}

core_supports_allow_insecure() {
    local v
    v=$(xrayui_core_version)
    [ -z "$v" ] && return 1
    version_ge "$v" "26.3.27" && return 1
    return 0
}

# Xray 26.7.11 removed the unencrypted Shadowsocks ciphers (none/plain) and refuses to start with them.
core_supports_ss_plain_cipher() {
    local v
    v=$(xrayui_core_version)
    [ -z "$v" ] && return 1
    version_ge "$v" "26.7.11" && return 1
    return 0
}

core_before() {
    local v
    xrayui_core_probe
    v=$(xrayui_core_version)
    [ -n "$v" ] && ! version_ge "$v" "$1"
}

CORE_FORMAT_JQ='
    def nested_outbound:
        IN(.protocol; "vless", "vmess", "trojan", "shadowsocks", "socks", "http")
        and ((.settings | type) == "object")
        and (.settings | has("vnext") or has("servers"));
    def flat_outbound:
        if nested_outbound then
            .settings |= (
                (if .address != null then {} else (.vnext[0] // .servers[0] // {}) end) as $server
                | del(.vnext, .servers) + ($server | del(.users)) + ($server.users[0] // {})
            )
        else . end;
    def fields(names): with_entries(select(.key | IN(names)));
    def nest_outbound:
        .protocol as $protocol
        | {vless: "vnext", vmess: "vnext", trojan: "servers", shadowsocks: "servers", socks: "servers", http: "servers"}[$protocol | tostring] as $list
        | if $list == null or (.settings | type) != "object" or .settings.address == null
            or ($protocol == "vless" and (.settings.reverse | type == "object" and (.tag // "") != ""))
          then .
          else .settings |= (
            fields("address", "port", "method", "password", "uot", "uotVersion", "ivCheck") as $server
            | fields("id", "encryption", "flow", "security", "user", "pass", "email", "level") as $user
            | (if $list == "vnext" then any($user[]; . != null) else ($user.user // "") != "" end) as $has_user
            | (if $list == "vnext" and $has_user then fields("testpre", "testseed", "experiments") else {} end) as $account
            | with_entries(select(.key | IN("vnext", "servers", ($server, $user, $account | keys[])) | not))
            + {($list): [
                if $protocol == "trojan" or $protocol == "shadowsocks" then $server + $user
                else $server + {users: (if $has_user then [$user + $account] else [] end)} end
            ]}
          ) end;
    def brutal_bandwidth:
        (tostring | ascii_downcase | explode) as $chars
        | ([$chars[] | select(. >= 97)][0]) as $unit
        | ([[$chars[] | select(. < 97 and . != 32)] | implode | tonumber?][0] // 0) as $value
        | if ($unit == 107 and $value >= 512 and $value < 524.288)
            or ($unit == 109 and $value >= 0.5 and $value < 0.524288)
            or ($unit == 103 and $value >= 0.5 / 1024 and $value < 0.000524288)
            or ($unit == 116 and $value >= 0.5 / 1048576 and $value < 0.000000524288)
          then "525 kbps" else . end;
    def post_size:
        (tostring | split("-") | map(tonumber? // -1)) as $bounds
        | if ($bounds | length) < 2 or ($bounds | max) == 0 or ($bounds | min) > 0 then .
          elif ($bounds | min) < 0 then 1000000
          else ($bounds | max) end;
    def transport_names:
        (.streamSettings | objects, (.. | objects | .downloadSettings | objects)) |= (
            (.method // .network) as $name
            | if ($name | type) == "string"
              then .network = ($name | ascii_downcase | {raw: "tcp", splithttp: "xhttp", mkcp: "kcp", websocket: "ws"}[.] // .) | del(.method)
              else . end
            | if (.security | type) == "string" then .security |= ascii_downcase else . end
        );
    def core_transport:
        (.streamSettings | .. | objects | (select(has("brutalUp")).brutalUp, select(has("brutalDown")).brutalDown)) |= brutal_bandwidth
        | (.streamSettings | .. | objects | select(has("scMaxEachPostBytes")).scMaxEachPostBytes) |= post_size
        | del(.streamSettings | .. | objects | select(.network == "xhttp") | .finalmask | objects | .quicParams | objects
            | select((.congestion | strings | ascii_downcase) == "brutal").congestion);
    def hop_interval:
        (tostring | split("-") | map(tonumber? // 0)) as $bounds
        | if ($bounds | length) > 2 or ($bounds | min) < 5 then 30
          elif ($bounds | length) == 2 then "\($bounds[0])-\($bounds[1])"
          else $bounds[0] end;
    def hop_ports:
        split(",") | length > 0 and all(.[]; startswith("env:") or (
            split("-") | (length == 2 or (length == 1 and (.[0] | startswith("0") | not)))
                and all(.[]; length > 0 and (explode | all(.[]; . >= 48 and . <= 57)))
                and (map(tonumber) | .[0] >= 1 and .[0] <= .[-1] and .[-1] <= 65535)));
    def udp_hop($place):
        if (.streamSettings | type) != "object" or .streamSettings.network != "hysteria" then .
        else .streamSettings |= (
            {
                mask: ([.finalmask.udp[]? | select(.type == "udphop") | .settings // {}][0]),
                quic: .finalmask.quicParams.udpHop,
                hysteria: .hysteriaSettings.udphop
            } as $hops
            | ([$hops.mask, $hops.quic, $hops.hysteria | objects
                | {ports: (.remotePorts // .ports // .port // "" | tostring | split(",") | map(split(" ") | map(select(. != "")) | join(" ") | select(. != "")) | join(",")), interval: (.interval | hop_interval)}
                | select(.ports | hop_ports)][0]) as $hop
            | any(.finalmask.udp[]?; .type | IN("xicmp", "realm", "turn")) as $blocked
            | (if (.sockopt.dialerProxy // "") == ""
                or ($place == "mask" and ($hops.mask.mode // "intervalLocal" | tostring | ascii_downcase | contains("intervallocal") | not))
              then $place else "hysteria" end) as $place
            | if ($hops | del(.[$place]) | all(.[]; . == null))
                or ($hop == null and $hops.mask == null)
                or ($place == "mask" and ($hops.mask != null or $blocked))
              then .
              else
                del(.hysteriaSettings.udphop, .finalmask.quicParams.udpHop)
                | del(.finalmask.udp[]? | select(.type == "udphop"))
                | if $hop == null or $blocked then .
                  elif $place == "mask" then .finalmask.udp += [{type: "udphop", settings: {mode: "intervalLocal,intervalRemote", interval: $hop.interval, remotePorts: $hop.ports}}]
                  elif $place == "quic" then .finalmask.quicParams.udpHop = $hop
                  elif .hysteriaSettings != null then .hysteriaSettings.udphop = {port: $hop.ports, interval: ($hop.interval | tostring | split("-")[0] | tonumber)}
                  else . end
                | del(.finalmask.quicParams | select(. == {}))
                | del(.finalmask.udp | select(. == []))
                | del(.finalmask | select(. == {}))
              end
        ) end;
    def freedom_rules(name):
        if IN(.protocol; "freedom", "direct") and (.settings | type) == "object" and (.settings | has("firewall") or has("finalRules")) then
            .settings |= ((.[name] // .firewall // .finalRules) as $rules | del(.firewall, .finalRules) | if $rules == null then . else .[name] = $rules end)
        else . end;
    def core_config:
        .inbounds[]? |= core_transport
        | if (.dns | type) == "object" and ((.dns.servers // []) | length) == 0
          then .dns.servers = [{address: "localhost", tag: "sys:localhost"}] else . end;
'

core_outbound_filter() {
    printf 'transport_names | '
    if core_before "26.12.22"; then
        printf 'freedom_rules("finalRules") | '
    else
        printf 'freedom_rules("firewall") | '
    fi
    if core_before "26.3.23"; then
        echo 'nest_outbound | udp_hop("hysteria")'
    elif core_before "26.9.9"; then
        echo 'nest_outbound | udp_hop("quic")'
    elif core_before "26.9.30"; then
        echo 'udp_hop(if ([.sendThrough, (.streamSettings | objects | .sockopt | objects | .interface, .mark, .dialerProxy)] - [null, "", "0.0.0.0", "::", 0]) == [] then "mask" else "hysteria" end)'
    elif core_before "26.12.22"; then
        echo 'udp_hop("mask")'
    else
        echo 'flat_outbound | core_transport | udp_hop("mask")'
    fi
}

outbound_for_core() {
    printf '%s' "$1" | jq -c "$CORE_FORMAT_JQ $(core_outbound_filter)"
}

core_inbounds_broken_by_counters() {
    local v
    v=$(xrayui_core_version)
    [ -z "$v" ] && return 0
    version_ge "$v" "26.9.30" || echo "tun"
    version_ge "$v" "26.4.13" || echo "hysteria"
}

get_or_create_hwid() {
    local hwid_file="$ADDON_SHARE_DIR/.hwid"
    if [ -f "$hwid_file" ]; then
        cat "$hwid_file"
        return
    fi
    local hwid=""
    if [ -f /proc/sys/kernel/random/uuid ]; then
        hwid=$(cat /proc/sys/kernel/random/uuid)
    else
        hwid=$(openssl rand -hex 16 | sed 's/\(.\{8\}\)\(.\{4\}\)\(.\{4\}\)\(.\{4\}\)\(.\{12\}\)/\1-\2-\3-\4-\5/')
    fi
    printf '%s' "$hwid" >"$hwid_file"
    printf '%s' "$hwid"
}

cleanup_stale_asdfiles() {
    # Purge orphaned xrayui staging files and any ASD (Asus Self Defense) backups
    local asdbk="/jffs/.asdbk"

    rm -f /tmp/xrayui_*.tmp.* 2>/dev/null
    rm -f /tmp/xrayui_dnsmasq_direct.tmp.* 2>/dev/null
    rm -f /tmp/xrayui_geoip4.* /tmp/xrayui_geoip6.* 2>/dev/null
    rm -f /tmp/xrayui_config.* /tmp/xrayui-dnsmasq-servers.* 2>/dev/null
    rm -f /tmp/xrayui_script.* /tmp/xrayui_payload* 2>/dev/null

    if [ -d "$asdbk" ]; then
        rm -f "$asdbk"/xrayui_*_bk "$asdbk"/*xrayui*.tmp.*_bk 2>/dev/null
    fi

}

urldecode_pct() {
    s=$(printf '%s' "$1" | sed 's/\\/\\\\/g')
    s=$(printf '%s' "$s" | sed -e 's/%\([0-9A-Fa-f][0-9A-Fa-f]\)/\\x\1/g')
    printf '%b' "$s"
}

safe_preview() {
    dd bs=200 count=1 2>/dev/null | tr '\r\n' ' '
}
