#!/bin/sh
# shellcheck disable=SC2034  # codacy:Unused variables

load_xrayui_config() {
    if [ -f "$XRAYUI_CONFIG_FILE" ]; then
        . "$XRAYUI_CONFIG_FILE"
    fi

    # override default values with environment variables
    XRAY_CONFIG_FILE="/opt/etc/xray/${profile:-$DEFAULT_XRAY_PROFILE_NAME}"

}

update_xrayui_config() {
    local key="$1"
    local value="$2"
    [ -f "$XRAYUI_CONFIG_FILE" ] || touch "$XRAYUI_CONFIG_FILE"
    # Escape for shell sourcing (the config file is sourced with .)
    local sh_safe
    sh_safe=$(printf '%s' "$value" | sed 's/[\\\"$`]/\\&/g')
    if grep -qE "^${key}=" "$XRAYUI_CONFIG_FILE"; then
        # Additionally escape for sed replacement string
        local sed_safe
        sed_safe=$(printf '%s' "$sh_safe" | sed 's/[|&\\]/\\&/g')
        sed "s|^${key}=.*|${key}=\"${sed_safe}\"|" "$XRAYUI_CONFIG_FILE" >"/tmp/xrayui_config.$$" && mv "/tmp/xrayui_config.$$" "$XRAYUI_CONFIG_FILE"
    else
        printf '%s="%s"\n' "$key" "$sh_safe" >>"$XRAYUI_CONFIG_FILE"
    fi
}

restore_reverse_section() {
    local copy="$XRAY_CONFIG_FILE.reverse"
    [ -f "$copy" ] && core_before "26.4.25" || return 0
    if jq -e '.reverse' "$XRAY_CONFIG_FILE" >/dev/null 2>&1; then
        mv -f "$copy" "$copy.old" && log_info "The configuration already has a Reverse Proxy section. The saved copy was not used and is in $copy.old."
        return 0
    fi
    jq -e '.reverse | objects' "$copy" >/dev/null 2>&1 || return 0
    if jq -e --slurpfile copy "$copy" '
        [$copy[0].reverse.portals[]?.tag] as $portals
        | any(.outbounds[]?.tag, (.inbounds[]?.settings | objects | .clients[]?.reverse | objects | .tag); . != null and IN($portals[]))' \
        "$XRAY_CONFIG_FILE" >/dev/null 2>&1; then
        log_warn "The Reverse Proxy settings were not restored: another outbound or client already uses the tag of a portal. They are still in $copy."
        return 0
    fi
    if ! jq_update_file "$XRAY_CONFIG_FILE" --slurpfile copy "$copy" '.reverse = $copy[0].reverse'; then
        log_error "Failed to restore the Reverse Proxy settings. They are still in $copy."
        return 1
    fi
    rm -f "$copy"
    log_ok "The installed Xray-core has the Reverse Proxy section again. Its settings were restored."
}

migrate_config_for_core() {
    [ -f "$XRAY_CONFIG_FILE" ] || return 0
    xrayui_core_probe
    local filter drop_reverse="" reverse_copy=""
    filter=".inbounds[]? |= transport_names | .outbounds[]? |= ($(core_outbound_filter))"
    core_before "26.12.22" || filter="$filter | core_config"
    if [ -n "$(xrayui_core_version)" ] && ! core_before "26.4.25"; then
        filter="$filter | del(.reverse)"
        drop_reverse=1
    fi
    jq -e "$CORE_FORMAT_JQ ($filter) != ." "$XRAY_CONFIG_FILE" >/dev/null 2>&1 || return 0

    log_info "Converting the configuration to the format of the installed Xray-core..."
    backup_xray_config
    if [ -n "$drop_reverse" ] && jq -e '.reverse // empty' "$XRAY_CONFIG_FILE" >/dev/null 2>&1; then
        if ! cp -f "$XRAY_CONFIG_FILE" "$XRAY_CONFIG_FILE.reverse"; then
            rm -f "$XRAY_CONFIG_FILE.reverse"
            log_error "Failed to save a copy of the Reverse Proxy settings. The configuration was left unchanged."
            return 1
        fi
        reverse_copy="$XRAY_CONFIG_FILE.reverse"
    fi
    if ! jq_update_file "$XRAY_CONFIG_FILE" "$CORE_FORMAT_JQ $filter"; then
        log_error "Failed to convert the configuration. It was left unchanged."
        return 1
    fi
    [ -n "$reverse_copy" ] && log_warn "The installed Xray-core has no Reverse Proxy section any more. Its settings were removed; a copy is in $reverse_copy."
    log_ok "Configuration converted. Settings that the installed Xray-core refuses were replaced or removed."
}

generate_xray_config() {
    # Validate base configuration
    if [ ! -f "$XRAY_CONFIG_FILE" ]; then
        log_warn "Base configuration file not found. Creating a default config..."
        mkdir -p /opt/etc/xray
        cat >$XRAY_CONFIG_FILE <<EOF
{
    "log": {
        "loglevel": "warning",
        "access": "$ADDON_LOGS_DIR/xray_access.log",
        "error": "$ADDON_LOGS_DIR/xray_error.log"
    },
    "inbounds":[],
    "outbounds":[],
    "routing": {
        "rules": []
    },
    "dns": {
        "servers": []
    }
}
EOF
        if [ $? -eq 0 ]; then
            log_ok "Default configuration created successfully."
        else
            log_error "Failed to create default configuration."
            exit 1
        fi
    else
        log_warn "Base configuration file already exists."
    fi
}
