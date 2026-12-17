#!/bin/sh

restart_dnsmasq() {
    if pidof dnsmasq >/dev/null; then
        killall dnsmasq
        while pidof dnsmasq >/dev/null; do usleep 100000; done
        sleep 1
    fi
    cp /opt/fake/dnsmasq.conf /etc/dnsmasq.conf
    if [ -f /jffs/configs/dnsmasq.conf.add ]; then
        cat /jffs/configs/dnsmasq.conf.add >>/etc/dnsmasq.conf
    fi
    if [ -x /jffs/scripts/dnsmasq.postconf ]; then
        /jffs/scripts/dnsmasq.postconf /etc/dnsmasq.conf
    fi
    /usr/sbin/dnsmasq --log-async
}

restart_firewall() {
    iptables -t mangle -F
    iptables -t mangle -X
    for table in filter mangle nat; do
        ip6tables -t $table -F
        ip6tables -t $table -X
    done
    iptables-restore </opt/fake/filter.rules
    iptables-restore </tmp/nat.boot
    /jffs/scripts/nat-start &
    /jffs/scripts/firewall-start &
}

handle_event() {
    case "$1" in
    start_* | stop_* | restart_*)
        action=${1%%_*}
        target=${1#*_}
        ;;
    *)
        action=""
        target=$1
        ;;
    esac
    logger -t rc_service "notify_rc $1"
    /jffs/scripts/service-event "$action" "$target"
    case "$1" in
    restart_dnsmasq | restart_firewall) "$1" ;;
    xrayui_*) ;;
    *) /opt/fake/gap "the service action $1" ;;
    esac
}

install_hooks() {
    log_info() { :; }
    log_debug() { :; }
    log_error() { echo "fake-router: $*" >&2; }
    {
        sed -n '/^setup_script_file() {/,/^}/p' /dist/xrayui
        sed -n '/^    setup_script_file "/p' /dist/xrayui
    } >/tmp/install-hooks.sh
    . /tmp/install-hooks.sh
    rm -f /tmp/install-hooks.sh
}

setup_log_rotation() {
    sed '/^case "\$1" in$/,$d' /dist/xrayui >/tmp/functions.sh
    (. /tmp/functions.sh && logrotate_setup)
    rm -f /tmp/functions.sh
}

load_tproxy_modules() {
    iptables -t mangle -N FAKE_PROBE
    iptables -t mangle -A FAKE_PROBE -p tcp -j TPROXY --on-port 1 --tproxy-mark 1
    iptables -t mangle -A FAKE_PROBE -p tcp -m socket --transparent -j RETURN
    iptables -t mangle -F FAKE_PROBE
    iptables -t mangle -X FAKE_PROBE
}

rm -f /dev/stdin
rm -rf /run/* /var/spool/cron/crontabs/*
cp /etc/nvram.txt /tmp/nvram.txt
mkdir -p /tmp/var/wwwext /run/lock /var/spool/cron/crontabs /opt/var/log \
    /opt/etc/xray /opt/etc/logrotate.d /opt/share/xrayui/logs \
    /jffs/scripts /jffs/configs /jffs/addons/xrayui /jffs/xrayui_custom

wan_ip=$(ip -4 -o addr show eth0 | awk '{ split($4, a, "/"); print a[1] }')
nvram set "wan0_ipaddr=$wan_ip"
nvram set "wan_ipaddr=$wan_ip"
nvram set "wan0_realip_ip=$wan_ip"
if [ "$(cat /proc/sys/net/ipv6/conf/all/disable_ipv6)" = 0 ]; then
    nvram set ipv6_service=dhcp6
fi
ip link add br0 type bridge
ip addr add "$(nvram get lan_ipaddr)/24" dev br0
ip link set br0 up
load_tproxy_modules
iptables -t nat -A POSTROUTING -o eth0 ! -s "$wan_ip" -j MASQUERADE
iptables-save -t nat >/tmp/nat.boot
iptables-restore </opt/fake/filter.rules

syslogd -O /tmp/syslog.log -s 5000
crond -l 9

awk '/^nameserver/ { print "server=" $2; exit }' /etc/resolv.conf >/tmp/resolv.dnsmasq
restart_dnsmasq

ln -sf /dist/xrayui /jffs/scripts/xrayui
ln -sf /dist/app.js /jffs/addons/xrayui/app.js
ln -sf /dist/index.asp /jffs/addons/xrayui/index.asp
install_hooks

first_start=""
if [ ! -f /opt/etc/xrayui.conf ]; then
    first_start=y
    printf '%s\n' "geoip_url=" "geosite_url=" "logs_dir=/opt/share/xrayui/logs" "xray_sleep_time=1" >/opt/etc/xrayui.conf
fi
if [ ! -f /jffs/addons/custom_settings.txt ]; then
    printf '%s\n' "xray_startup y" "xray_version 1.0.0" >/jffs/addons/custom_settings.txt
fi
/jffs/scripts/xrayui service_event configuration generatedefaultconfig
[ -z "$first_start" ] || setup_log_rotation

busybox-router mkfifo /tmp/rc.fifo
exec 3<>/tmp/rc.fifo
/opt/fake/bin/node /opt/fake/httpd.js 3>&- &
/jffs/scripts/post-mount 3>&-

while read -r event <&3; do
    handle_event "$event" 3>&-
done
