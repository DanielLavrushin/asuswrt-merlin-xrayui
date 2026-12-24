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

migrate_nested_outbounds_config() {
    [ -f "$XRAY_CONFIG_FILE" ] || return 0
    core_reads_nested_outbounds && return 0
    jq -e "$FLAT_OUTBOUND_JQ any(.outbounds[]?; nested_outbound)" "$XRAY_CONFIG_FILE" >/dev/null 2>&1 || return 0

    log_info "Converting outbound settings to the format of the installed Xray-core..."
    backup_xray_config
    if ! jq_update_file "$XRAY_CONFIG_FILE" "$FLAT_OUTBOUND_JQ .outbounds |= map(flat_outbound)"; then
        log_error "Failed to convert the outbound settings. The configuration was left unchanged."
        return 1
    fi
    log_ok "Outbound settings converted: Xray-core 26.12.22 and later do not start with vnext and servers."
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
