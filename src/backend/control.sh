#!/bin/sh
# shellcheck disable=SC2034  # codacy:Unused variables

start() {

    load_xrayui_config

    # Checked under the restart lock, which UI/CLI stops also hold
    if [ "${WATCHDOG_RUN:-false}" = "true" ] && [ ! -f "$XRAY_DESIRED_STATE_FILE" ]; then
        log_info "Xray was stopped on purpose while the watchdog was waiting. Not restarting it."
        return 0
    fi

    watchdog_mark_desired

    migrate_tun_inbounds_config
    restore_reverse_section
    migrate_config_for_core

    cleanup_stale_asdfiles

    # Prevent duplicate starts - check if the Xray daemon is already running
    local existing_pid=$(get_xray_daemon_pid)
    if [ -n "$existing_pid" ]; then
        if [ "${FORCE_RESTART:-false}" = "true" ]; then
            log_warn "Xray daemon (PID: $existing_pid) is still running during restart. Forcing it to stop."
            kill_xray_daemon -9

            local tries=0
            while [ -n "$(get_xray_daemon_pid)" ] && [ "$tries" -lt 5 ]; do
                sleep 1
                tries=$((tries + 1))
            done

            rm -f "$XRAY_PIDFILE"

            existing_pid=$(get_xray_daemon_pid)
            if [ -n "$existing_pid" ]; then
                log_error "Failed to force-stop the Xray daemon (PID: $existing_pid). Aborting start."
                return 1
            fi
        else
            log_warn "Xray is already running (PID: $existing_pid). Skipping start."
            if ! firewall_is_configured; then
                log_warn "Xray firewall rules are missing while Xray is running. Restoring them."
                configure_firewall
            fi
            return 0
        fi
    fi

    local skip_test="${skip_test:-false}"

    if [ "$skip_test" = "true" ]; then
        log_info "Skipping Xray configuration test as per user settings."
    else
        api_ensure_configuration
        test_xray_config
    fi

    log_info "Starting $ADDON_TITLE"

    local TPROXY_MODE=$(
        jq -r '
    .inbounds? // []
    | map(.streamSettings.sockopt.tproxy? // "off")
    | if any(. != "off") then "on" else "off" end
  ' "$XRAY_CONFIG_FILE"
    )

    if [ "$TPROXY_MODE" = "on" ]; then
        log_info "TPROXY mode is $TPROXY_MODE. Increasing max open files to 65535."
        ulimit -Hn 65535
        ulimit -Sn 65535
    fi

    local HAS_WG_OUTBOUND=$(
        jq -r '
    .outbounds? // []
    | map(.protocol? // "")
    | if any(. == "wireguard") then "yes" else "no" end
  ' "$XRAY_CONFIG_FILE"
    )

    if [ "$HAS_WG_OUTBOUND" = "yes" ]; then
        local svm_path="/proc/sys/net/ipv4/conf/all/src_valid_mark"
        if [ ! -e "$svm_path" ]; then
            log_warn "WireGuard outbound detected but $svm_path is unavailable; gVisor outbound may not work."
        else
            local current_svm=$(cat "$svm_path" 2>/dev/null)
            if [ "$current_svm" != "1" ]; then
                log_info "WireGuard outbound detected. Setting net.ipv4.conf.all.src_valid_mark=1."
                if ! { sysctl -w net.ipv4.conf.all.src_valid_mark=1 >/dev/null 2>&1 ||
                    echo 1 >"$svm_path" 2>/dev/null; }; then
                    log_warn "Failed to set net.ipv4.conf.all.src_valid_mark=1; WireGuard gVisor outbound may not work."
                fi
            fi
        fi
    fi

    local xray_clear_logs=${logs_dor:-false}
    if [ "$xray_clear_logs" = "true" ]; then
        log_info "Clearing Xray logs..."
        rm -f "$ADDON_LOGS_DIR/xray_access.log"
        rm -f "$ADDON_LOGS_DIR/xray_error.log"
        rm -f "$ADDON_LOGS_DIR/xrayui_ip2domain.cache"
    fi

    if [ ! -d "$ADDON_LOGS_DIR" ]; then
        mkdir -p "$ADDON_LOGS_DIR"
    fi

    update_loading_progress "Starting $ADDON_TITLE..."
    if api_config_required; then

        api_apply_configuration

        local xray_config_name=$(basename "$XRAY_CONFIG_FILE")
        local xray_api_config="/opt/etc/xray/xrayui/${xray_config_name%.json}-api.json"

        local XRAY_EXTRA_CFG=""
        if [ -f "$xray_api_config" ]; then
            XRAY_EXTRA_CFG="-c $xray_api_config"
            log_info "Loading API extension $xray_api_config."
        else
            log_info "No API extension for $(basename "$XRAY_CONFIG_FILE"); running plain config."
        fi
    fi

    process_subscriptions "$XRAY_CONFIG_FILE"

    XRAY_ARGS="-c $XRAY_CONFIG_FILE $XRAY_EXTRA_CFG"
    log_debug "Starting Xray with args: $XRAY_ARGS"
    $IONICE $NICE xray $XRAY_ARGS </dev/null >/dev/null 2>&1 3>&- 4>&- 5>&- 6>&- 7>&- 8>&- 9>&- 387>&- 386>&- &
    echo $! >"$XRAY_PIDFILE"
    log_debug "Xray started with PID $(cat "$XRAY_PIDFILE")"
    traffic_mark_run "$(cat "$XRAY_PIDFILE")"

    xray_sleep_time="${xray_sleep_time:-10}"
    if [ "$xray_sleep_time" -gt 0 ]; then
        i=1
        while [ "$i" -le "$xray_sleep_time" ]; do
            update_loading_progress "Waiting $i/$xray_sleep_time seconds for Xray to initialize..."
            log_debug "Waiting $i/$xray_sleep_time seconds for Xray to initialize..."
            sleep 1
            i=$((i + 1))
        done
    fi

    configure_firewall
}

stop() {
    local rc=0
    local pid
    log_info "Stopping $ADDON_TITLE"

    watchdog_clear_desired

    update_loading_progress "Stopping $ADDON_TITLE"

    traffic_collect

    if [ -f "$XRAY_PIDFILE" ]; then
        rm -f "$XRAY_PIDFILE"
        log_info "PID file $XRAY_PIDFILE removed successfully."
    fi

    if [ -n "$(get_xray_daemon_pid)" ]; then
        kill_xray_daemon -TERM

        local waited=0
        while [ -n "$(get_xray_daemon_pid)" ] && [ "$waited" -lt 10 ]; do
            log_debug "Waiting for Xray to stop... ($waited/10)"
            update_loading_progress "Waiting for Xray to stop... ($waited/10)"
            sleep 1
            waited=$((waited + 1))
        done

        if [ -n "$(get_xray_daemon_pid)" ]; then
            log_warn "Xray did not stop in time. Sending SIGKILL."
            kill_xray_daemon -9
            sleep 1
        fi

        for pid in $(get_xray_daemon_pids); do
            log_error "Xray daemon is still running after SIGKILL (PID: $pid)."
            rc=1
        done
    else
        log_info "Xray daemon is not running."
    fi

    cleanup_firewall

    cleanup_stale_asdfiles

    return "$rc"
}

# Returned when a strict acquire times out, so callers can tell it from a failed start or stop
RESTART_LOCK_BUSY_RC=75

# One lock for restarts, UI/CLI starts and stops, and the watchdog.
# With "true", a timeout returns RESTART_LOCK_BUSY_RC instead of going ahead without the lock.
restart_lock_acquire() {
    local strict="${1:-false}"
    local waited=0
    RESTART_LOCK_HELD=false

    if which flock >/dev/null 2>&1 && touch "$XRAY_RESTART_LOCKFILE" 2>/dev/null; then
        eval exec "$XRAY_RESTART_LOCK_FD>$XRAY_RESTART_LOCKFILE"
        RESTART_LOCK_HELD=true

        while ! flock -n "$XRAY_RESTART_LOCK_FD"; do
            if [ "$waited" -ge 120 ]; then
                if [ "$strict" = "true" ]; then
                    log_error "Timed out waiting for another start, stop or restart to finish. Nothing was changed. Try again."
                    eval exec "$XRAY_RESTART_LOCK_FD>&-"
                    RESTART_LOCK_HELD=false
                    return "$RESTART_LOCK_BUSY_RC"
                fi
                log_warn "Timed out waiting for the running restart to finish. Restarting anyway."
                break
            fi
            if [ "$waited" -eq 0 ]; then
                log_warn "Another restart is already in progress. Waiting for it to finish..."
            fi
            update_loading_progress "Another restart is in progress. Waiting..."
            sleep 2
            waited=$((waited + 2))
        done
    fi
}

# Non-blocking variant for the watchdog: returns 1 while someone else holds the lock
restart_lock_try() {
    RESTART_LOCK_HELD=false
    if ! which flock >/dev/null 2>&1 || ! touch "$XRAY_RESTART_LOCKFILE" 2>/dev/null; then
        return 0
    fi
    eval exec "$XRAY_RESTART_LOCK_FD>$XRAY_RESTART_LOCKFILE"
    if ! flock -n "$XRAY_RESTART_LOCK_FD"; then
        eval exec "$XRAY_RESTART_LOCK_FD>&-"
        return 1
    fi
    RESTART_LOCK_HELD=true
}

restart_lock_release() {
    if [ "${RESTART_LOCK_HELD:-false}" = "true" ]; then
        flock -u "$XRAY_RESTART_LOCK_FD" 2>/dev/null
        eval exec "$XRAY_RESTART_LOCK_FD>&-"
    fi
    RESTART_LOCK_HELD=false
}

# UI/CLI start and stop: never run without the lock, or a stop could be undone
with_restart_lock() {
    restart_lock_acquire true || return
    "$@"
    local rc=$?
    restart_lock_release
    return "$rc"
}

# Keeps the old behaviour: after the timeout it restarts anyway
restart() {
    restart_lock_acquire
    restart_unlocked
    local rc=$?
    restart_lock_release
    return "$rc"
}

# The caller holds the restart lock
restart_unlocked() {
    log_info "Restarting $ADDON_TITLE"

    POST_RESTART_DNSMASQ="true"

    stop

    FORCE_RESTART=true
    start
    local start_rc=$?
    FORCE_RESTART=false

    if [ "$POST_RESTART_DNSMASQ" = "true" ]; then
        dnsmasq_restart
    fi

    POST_RESTART_DNSMASQ="false"

    return "$start_rc"
}
