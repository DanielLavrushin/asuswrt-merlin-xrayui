FROM busybox:1.25.1 AS router-busybox

FROM golang:1.25-alpine AS datbuilder
COPY xraydatbuilder/src /src
WORKDIR /src
RUN CGO_ENABLED=0 go build -trimpath -o /xraydatbuilder .

FROM alpine:3.23
ARG XRAY_CORE
RUN apk add --no-cache nodejs jq sed curl wget openssl iptables ipset iproute2 \
        dnsmasq logrotate net-tools conntrack-tools unzip gcompat wireguard-tools-wg \
    && mkdir -p /opt/bin /opt/sbin /opt/etc /opt/fake/bin /opt/share/xrayui \
    && wget -q -O /tmp/xray.zip "https://github.com/XTLS/Xray-core/releases/download/v${XRAY_CORE}/Xray-linux-64.zip" \
    && unzip -q /tmp/xray.zip xray geoip.dat geosite.dat -d /opt/sbin \
    && rm /tmp/xray.zip \
    && for asset in v2dat/releases/latest/download/v2dat-amd64 rtls-scanner/releases/latest/download/rtls-scanner-amd64 b4sni/releases/latest/download/b4sni-linux-amd64; do \
        wget -q -O - "https://github.com/DanielLavrushin/$asset.tar.gz" | tar -xzf - -C /opt/share/xrayui || exit 1; \
    done \
    && wget -q -O /opt/share/xrayui/Country.mmdb https://github.com/Loyalsoldier/geoip/releases/latest/download/Country.mmdb \
    && chmod 755 /opt/sbin/xray /opt/share/xrayui/v2dat /opt/share/xrayui/rtls-scanner /opt/share/xrayui/b4sni \
    && for tool in sed curl wget netstat; do cp -L "$(which "$tool")" "/opt/bin/$tool"; done \
    && ln -s /usr/sbin/logrotate /opt/sbin/logrotate \
    && echo 'include /opt/etc/logrotate.d' >/opt/etc/logrotate.conf \
    && mv /usr/bin/node /opt/fake/bin/node \
    && echo 'admin:x:0:0:admin:/root:/bin/sh' >>/etc/passwd
COPY --from=datbuilder /xraydatbuilder /opt/share/xrayui/xraydatbuilder
COPY --from=router-busybox /bin/busybox /bin/busybox-router
COPY fake-router/applets fake-router/commands /opt/fake/
RUN sed -i -E 's/([0-9])command\x00/\1commanc\x00/;s/([0-9])echo\x00/\1echn\x00/;s/([0-9])getopts\x00/\1getoptr\x00/;s/([0-9])printf\x00/\1prints\x00/;s/([0-9])test\x00/\1tess\x00/;s/([0-9])\[\x00/\1Z\x00/;s/\x00RANDOM\x00/\x00RANDON\x00/;s/([a-z]{4,5})[a-z]:\]\x00/\1_:]\x00/g;s/-(type|i?path|wholename|regex|perm|mmin|newer|inum|user|group|size|links|mindepth|maxdepth|prune|delete|xdev|depth|not|and|or)\x00/=\1\x00/g' /bin/busybox-router \
    && while read -r applet; do \
        /bin/busybox-router --list | grep -qx -- "$applet" || continue; \
        rm -f "/bin/$applet" "/sbin/$applet" "/usr/bin/$applet" "/usr/sbin/$applet"; \
        /bin/busybox-router ln -s /bin/busybox-router "/bin/$applet"; \
    done </opt/fake/applets \
    && test "$(echo super | /bin/tr -d '[:space:]')" = ur \
    && ! /bin/sh -c 'command true' 2>/dev/null \
    && ! find /etc/hosts -type f 2>/dev/null \
    && ! find /etc/hosts -maxdepth 0 2>/dev/null \
    && test "$(find /etc -name hosts)" = /etc/hosts \
    && test "$(/bin/sh -c 'type printf')" = 'printf is /bin/printf'
RUN cat /opt/fake/applets /opt/fake/commands | while read -r name; do \
        for dir in /opt/bin /opt/sbin /sbin /bin /usr/sbin /usr/bin; do \
            [ -e "$dir/$name" ] && echo "$dir/$name" && readlink -f "$dir/$name"; \
        done; \
    done | sort -u >/opt/fake/kept \
    && for file in /opt/bin/* /opt/sbin/* /sbin/* /bin/* /usr/sbin/* /usr/bin/*; do \
        [ -x "$file" ] && [ ! -d "$file" ] && echo "$file"; \
    done | grep -vxFf /opt/fake/kept | xargs rm -f \
    && rm /opt/fake/kept
COPY fake-router/rootfs/ /
COPY fake-router/httpd.js /opt/fake/httpd.js
ENV PATH=/opt/bin:/opt/sbin:/sbin:/bin:/usr/sbin:/usr/bin
EXPOSE 80
ENTRYPOINT ["/opt/fake/init.sh"]
