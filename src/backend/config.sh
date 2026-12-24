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

migrate_config_for_core() {
    [ -f "$XRAY_CONFIG_FILE" ] || return 0
    local filter="." drop_reverse="" reverse_copy=""
    if core_before "26.9.9"; then
        filter=".outbounds[]? |= nest_outbound"
    elif ! core_before "26.12.22"; then
        filter="core_config"
    fi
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
