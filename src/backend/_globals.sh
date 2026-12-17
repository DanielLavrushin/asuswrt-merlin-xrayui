#!/bin/sh
# shellcheck disable=SC2034  # codacy:Unused variables

export PATH="/opt/bin:/opt/sbin:/sbin:/bin:/usr/sbin:/usr/bin"
export LC_ALL=C
unset LD_LIBRARY_PATH

source /usr/sbin/helper.sh

ADDON_TAG="xrayui"
ADDON_TAG_UPPER="XRAYUI"
ADDON_TITLE="Xray UI"

XRAYUI_VERSION="1.0.0"
# Xray-core version fresh installs get: the one this XRAYUI release was tested with.
# Raise it together with tools/xray-schema/schema.json, see tools/xray-schema/README.md.
XRAYUI_TESTED_CORE="26.11.9"

ADDON_WEB_DIR="/www/user/$ADDON_TAG"

ADDON_SCRIPT="/jffs/scripts/$ADDON_TAG"
ADDON_SHARE_DIR="/opt/share/$ADDON_TAG"
ADDON_JFFS_ADN_DIR="/jffs/addons/$ADDON_TAG"
ADDON_USER_SCRIPTS_DIR="/jffs/${ADDON_TAG}_custom"
ADDON_LOGS_DIR="$ADDON_SHARE_DIR/logs"
ADDON_TMP_DIR="$ADDON_SHARE_DIR/tmp"

ADDON_DEBUG="false"

XRAYUI_LOCKFILE=/tmp/$ADDON_TAG.lock

UI_RESPONSE_FILE="$ADDON_WEB_DIR/xray-ui-response.json"

XRAYUI_CLIENTS_FILE="$ADDON_SHARE_DIR/xray_clients_online.json"
XRAYUI_CONNECTION_STATUS_FILE="$ADDON_SHARE_DIR/xray_connection_status.json"
XRAYUI_SUBSCRIPTIONS_FILE="$ADDON_SHARE_DIR/xray_subscriptions.json"
XRAYUI_GEOTAGS_FILE="$ADDON_SHARE_DIR/geodata_tags.json"
XRAYUI_FAILOVER_STATE_FILE="$ADDON_SHARE_DIR/xray_failover_state.json"
XRAYUI_TRAFFIC_FILE="$ADDON_SHARE_DIR/xray_traffic.json"
DEFAULT_XRAY_PROFILE_NAME="config.json"
DEFAULT_GEOIP_URL="https://github.com/Loyalsoldier/v2ray-rules-dat/releases/latest/download/geoip.dat"
DEFAULT_GEOSITE_URL="https://github.com/Loyalsoldier/v2ray-rules-dat/releases/latest/download/geosite.dat"

XRAYUI_CONFIG_FILE="/opt/etc/$ADDON_TAG.conf"

XRAY_VERSION="0.0"
XRAYUI_CORE_VER_CACHE=""
XRAYUI_CORE_ERR=""
XRAY_PIDFILE=/var/run/xray.pid
XRAY_RESTART_LOCKFILE=/tmp/$ADDON_TAG.restart.lock
XRAY_RESTART_LOCK_FD=387
XRAY_CONFIG_FILE="/opt/etc/xray/${profile:-$DEFAULT_XRAY_PROFILE_NAME}"

POST_RESTART_DNSMASQ="false"
FIREWALL_FROM_HOOK="false"

IPSET_BYPASS_V4="${ADDON_TAG_UPPER}_BYPASS4"
IPSET_BYPASS_V6="${ADDON_TAG_UPPER}_BYPASS6"
IPSET_PROXY_V4="${ADDON_TAG_UPPER}_PROXY4"
IPSET_PROXY_V6="${ADDON_TAG_UPPER}_PROXY6"
IPSET_BYPASS_NET_V4="${ADDON_TAG_UPPER}_BYPASS4_NET"
IPSET_BYPASS_NET_V6="${ADDON_TAG_UPPER}_BYPASS6_NET"
IPSET_PROXY_NET_V4="${ADDON_TAG_UPPER}_PROXY4_NET"
IPSET_PROXY_NET_V6="${ADDON_TAG_UPPER}_PROXY6_NET"
IPSET_LEARNED_FILE="$ADDON_SHARE_DIR/dnsmasq/learned.ipset"

IONICE=""
NICE=""
ionice -c3 true >/dev/null 2>&1 && IONICE="ionice -c3"
nice -n 19 true >/dev/null 2>&1 && NICE="nice -n 19"

if [ -f "$XRAYUI_CONFIG_FILE" ]; then
    . "$XRAYUI_CONFIG_FILE"
fi

if [ ! -f "$XRAY_CONFIG_FILE" ]; then
    XRAY_CONFIG_FILE="/opt/etc/xray/config.json"
fi
