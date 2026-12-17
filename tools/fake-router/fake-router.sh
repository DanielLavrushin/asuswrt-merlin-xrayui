#!/bin/sh
set -eu

here=$(cd "$(dirname "$0")" && pwd)
root=$(git rev-parse --show-toplevel)
name="fake-router-${FAKE_ROUTER:-$(basename "$root")}"
cache="${XDG_CACHE_HOME:-$HOME/.cache}/xrayui-fake-router"
label=xrayui.fake-router.root
image=xrayui-fake-router
network=xrayui-fake-wan

die() {
    echo "fake-router: $*" >&2
    exit 1
}

owner() {
    docker inspect -f "{{index .Config.Labels \"$label\"}}" "$name" 2>/dev/null || true
}

is_running() {
    [ "$(docker inspect -f '{{.State.Running}}' "$name" 2>/dev/null)" = true ]
}

has_ipv6() {
    [ "$(docker inspect -f '{{index .HostConfig.Sysctls "net.ipv6.conf.all.disable_ipv6"}}' "$name")" = 0 ]
}

lock() {
    exec 9>"${XDG_RUNTIME_DIR:-/tmp}/$name.lock"
    flock 9
}

lock_cache() {
    exec 8>"${XDG_RUNTIME_DIR:-/tmp}/xrayui-fake-router.lock"
    flock 8
}

require_own() {
    [ "$(owner)" = "$root" ] || die "$name is not running for $root. Start it with: $0 up"
}

url() {
    echo "http://$(docker port "$name" 80/tcp | head -n 1)/user1.asp"
}

firmware() {
    router="${FAKE_ROUTER_FIRMWARE_HOST:-}"
    [ -n "$router" ] || die "the firmware's web files are copied over ssh from a router with Asuswrt-Merlin, once. Set FAKE_ROUTER_FIRMWARE_HOST=<user>@<router>"
    [ -z "$(docker ps -q -f "label=$label")" ] || die "running fake routers use the cache. Stop them first: $0 list"
    echo "Copying the firmware web files from $router to $cache"
    rm -rf "$cache.new"
    mkdir -p "$cache.new"
    ssh "$router" 'tar -C / -cf - www usr/sbin/helper.sh usr/sbin/cru' >"$cache.new/firmware.tar" 8>&- 9>&- || die "could not read the firmware files from $router"
    tar -xf "$cache.new/firmware.tar" -C "$cache.new"
    rm "$cache.new/firmware.tar"
    sed -i '/url: *"user[0-9]*\.asp"/d' "$cache.new/www/require/modules/menuTree.js"
    rm -rf "$cache"
    mv "$cache.new" "$cache"
}

wait_ready() {
    tries=0
    until docker exec "$name" sh -c "pidof dnsmasq && jq -e '(.xray.core_version // \"\") != \"\" $1' /www/user/xrayui/xray-ui-response.json" >/dev/null 2>&1; do
        tries=$((tries + 1))
        [ "$tries" -lt 90 ] || die "$name did not finish starting. Read: docker logs $name. Then: $0 down"
        is_running || die "$name stopped while starting. Read: docker logs $name. Then: $0 down"
        sleep 1
    done
}

up() {
    lock
    holder=$(owner)
    if [ -n "$holder" ]; then
        [ "$holder" = "$root" ] || die "$name is reserved by $holder. Pick another name with FAKE_ROUTER=<name>"
        [ "${FAKE_ROUTER_IPV6:-0}" != 1 ] || has_ipv6 || die "$name was created without IPv6. Run: $0 down, then up again"
        if ! is_running; then
            lock_cache
            docker start "$name" >/dev/null
            exec 8>&-
        fi
        wait_ready ""
        url
        return
    fi
    [ -f "$root/dist/xrayui" ] || die "$root/dist is missing. Run: pnpm run build"
    lock_cache
    [ -f "$cache/usr/sbin/helper.sh" ] || firmware
    core=$(sed -n 's/^XRAYUI_TESTED_CORE="\(.*\)"/\1/p' "$root/src/backend/_globals.sh")
    built=$(docker build -q --label "$label.image" --build-arg "XRAY_CORE=$core" -t "$image:$core" -f "$here/Dockerfile" "$here/..")
    docker network inspect "$network" >/dev/null 2>&1 || docker network create --subnet 203.0.113.0/24 "$network" >/dev/null || docker network inspect "$network" >/dev/null
    docker run -d --init --name "$name" --label "$label=$root" --network "$network" \
        --cap-add NET_ADMIN --cap-add NET_RAW --device /dev/net/tun \
        --tmpfs /tmp:exec --memory 1g --memory-swap 1g \
        --sysctl net.ipv4.conf.all.route_localnet=1 --sysctl net.ipv4.conf.all.rp_filter=0 \
        --sysctl "net.ipv6.conf.all.disable_ipv6=$([ "${FAKE_ROUTER_IPV6:-0}" = 1 ] && echo 0 || echo 1)" \
        -p 127.0.0.1::80 \
        -e FW_REAL_PATH=/usr/bin \
        -v "$root/dist:/dist:ro" \
        -v "$here/../../tests/backend/firewall/bin/jq:/opt/bin/jq:ro" \
        -v "$cache/www:/www:ro" \
        -v "$cache/usr/sbin/helper.sh:/usr/sbin/helper.sh:ro" \
        -v "$cache/usr/sbin/cru:/usr/sbin/cru:ro" \
        "$built" >/dev/null || die "$name could not be created"
    docker image prune -af --filter "label=$label.image" >/dev/null || true
    exec 8>&-
    wait_ready "and .loading == null"
    url
}

remove_clients() {
    docker ps -aq -f "label=$label.client=$name" | xargs -r docker rm -f >/dev/null
}

reboot() {
    remove_clients
    lock_cache
    docker restart "$name" >/dev/null
    exec 8>&-
    wait_ready "and .loading == null"
    url
}

start_client() {
    docker run -d --name "$box" --label "$label.client=$name" --network none --pid "container:$name" --cap-add NET_ADMIN \
        --entrypoint sh "$(docker inspect -f '{{.Image}}' "$name")" -c 'echo $$ >/tmp/pid; exec tail -f /dev/null' >/dev/null \
        && pid=$(docker exec "$box" sh -c 'until [ -s /tmp/pid ]; do usleep 100000; done; cat /tmp/pid') \
        && docker exec "$name" sh -c "ip link del lan$host 2>/dev/null; ip link add lan$host type veth peer name eth0 address 02:00:00:00:00:$host netns $pid && ip link set lan$host master br0 up" \
        && docker exec "$box" sh -c "ip addr add 192.168.50.$host/24 dev eth0 && ip link set eth0 up && ip route add default via 192.168.50.1 && echo nameserver 192.168.50.1 >/etc/resolv.conf"
}

client() {
    device=${1:-}
    case "$device" in
    laptop) host=10 ;;
    phone) host=11 ;;
    *) die "usage: $0 client laptop|phone '<command>'" ;;
    esac
    shift
    box="fake-client-${name#fake-router-}-$device"
    lock
    if [ "$(docker inspect -f '{{.State.Running}}' "$box" 2>/dev/null)" != true ]; then
        docker rm -f "$box" >/dev/null 2>&1 || true
        start_client || {
            docker rm -f "$box" >/dev/null 2>&1
            die "$box could not be created"
        }
    fi
    exec 9>&-
    docker exec -i "$box" sh -c "$*"
}

case "${1:-}" in
up) up ;;
down)
    require_own
    remove_clients
    docker rm -f "$name" >/dev/null
    ;;
reboot)
    require_own
    reboot
    ;;
client)
    require_own
    shift
    client "$@"
    ;;
url)
    require_own
    url
    ;;
list) docker ps -a --filter "label=$label" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}\t{{.Label \"$label\"}}" ;;
sh)
    require_own
    shift
    if [ $# -gt 0 ]; then
        docker exec -i "$name" sh -c "$*"
    else
        docker exec -it "$name" sh
    fi
    ;;
log)
    require_own
    docker exec "$name" cat /tmp/syslog.log
    docker logs "$name"
    ;;
firmware)
    lock_cache
    firmware
    ;;
*) die "usage: $0 up | down | reboot | url | list | sh [command] | client laptop|phone <command> | log | firmware" ;;
esac
