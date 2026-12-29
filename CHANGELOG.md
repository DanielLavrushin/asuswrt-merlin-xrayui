# Changelog

All notable changes to XRAYUI are documented in this file.

## [Unreleased]

### Fixed

- A backup did not download when the router's page was opened over HTTPS with a self-signed certificate: Chrome cancelled the download without a message.

## [0.74.1] - 2026-12-29

### Added

- **Firewall** in the settings of a Freedom outbound allows or blocks destinations by address, port and network. An `allow` rule lets clients of `VLESS`, `VMess`, `Trojan` and other proxy inbounds open the router's page or a device in the local network, which Xray blocks by default. The setting needs Xray 26.5.3 or newer.

### Fixed

- Xray-core 26.12.22 still did not start on routers that have the `busybox` package from Entware. XRAYUI took this core for a much older one there, so every start and every **Apply** put VLESS, VMess, Trojan, Shadowsocks, SOCKS and HTTP outbounds back into the old format, even after a correction by hand.

### Security

- **Hide sensitive data** left a public IP address readable when it was written with a leading `!`, for example in a routing rule. An address with `/32` or `/128` stayed readable where it was repeated, such as in a tag.

## [0.74.0] - 2026-12-28

### Added

- **expand all** in the window with the configuration file opens all of its sections at once.

### Changed

- XRAYUI follows the design of the router's web interface: the classic one, ROG, TUF, the teal design of the GS models, ASUSWRT 6 and the Asuswrt 6 theme of Gnuton builds, the last two in light and dark. Windows, tabs, logs, the traffic chart and hints take their colours from the current design, and small buttons have the same size everywhere.
- The page can be used with the keyboard, except for changing the order of list entries. The selected control has a visible frame, and **Esc** closes only the top window. Hints also open on keyboard focus, and screen readers get a name for every field and button.

### Fixed

- In the ASUSWRT 6 design, settings windows opened outside the visible part of the page, and hints did not open.
- In the routing rule window, **Tab** or **Enter** wrote `geosite:undefined` into the rule when the list of suggestions was open and none was selected. A click on the name of a user did not select this user. In the **Associated rules** of a DNS server, a rule without a friendly name was an empty row.
- A language change in the header of the router's page opened a second browser tab or did nothing, and the XRAYUI page kept the old language.

## [0.73.0] - 2026-12-26

### Added

- More Xray settings, which until now could only be written into the configuration by hand: **Excluded IPs** in the sniffing settings (Xray-core 26.4.13 and later), **Rule tag** in the routing rules, and in **Transparent Proxy Settings** the **Happy Eyeballs** settings of outbounds and **IPv6 only** for inbounds. Editing a rule in the UI also removed a rule tag written by hand, and it is kept now. ([#457](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/457))
- **Skip the connection check** in the settings of an outbound leaves it out of the Xray connection check and hides its status circle. An outbound that leads to a device in the local network cannot reach the probe URL and always showed a red circle. A warning is shown when the outbound is in the auto-fallback pool or in a balancer that relies on the check: **leastPing** and **leastLoad** skip an unchecked outbound.
- **DNS only through Xray** in **General Options** is for a DNS inbound created by hand, on any port and with its own routing rules. The router sends its DNS queries only to that inbound, and queries to port 53 that go past Xray are blocked. This is the former **Prevent DNS leaks** setting, which 0.68.0 to 0.72.0 did not show.

### Changed

- Outbounds are saved in the format that Xray-core 26.12.22 requires, when the installed version is 26.9.9 or later. When Xray starts with 26.12.22 or later, an older configuration is converted, after a backup in `/opt/etc/xray`. When it starts with a version older than 26.9.9, the outbounds get the previous format back, also after a backup. With an empty **Servers** list, 26.12.22 and later also get `localhost`, the resolver of the router, as the DNS server. XRAYUI 0.72.0 and earlier show outbounds in the new format with an empty server address. ([#485](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/485), [#493](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/493))
- With **DNS leak protection** on, routing rules with the DNS tag (`dnsQuery`) among the **Inbound connections** decide which outbound the lookups of Xray take. Saved rules of this kind had no effect before and take effect with the next **Apply**. Without such a rule, lookups leave through the first proxy outbound as before.
- The **Reverse Proxy** section appears only with Xray-core older than 26.4.25, because newer versions have removed this feature. When Xray starts with a newer version, the settings of this section are removed from the configuration. A copy of the file that still has them stays in `/opt/etc/xray`, with `.reverse` at the end of its name. When Xray starts with an older version again, the settings come back from this copy.
- Port hopping on a Hysteria outbound is not used when **Dealer Proxy** is set and, with Xray-core 26.9.9, when **Interface**, **Mark** or **Send through** is set. The ports stay saved. It is removed on save next to a `realm` or `turn` finalmask and with a port list that is not valid. The transport settings show the reason.
- The transport of an inbound or outbound is always saved with the key `network` and its short name, such as `ws`. When Xray starts, a configuration that has the key `method` or another name is converted, after a backup in `/opt/etc/xray`. ([#498](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/498))
- In the update window only the changelog scrolls, so the version selector and the buttons are always visible. The install button is larger than the button that skips the update.

### Fixed

- Xray did not start after an update to Xray-core 26.12.22 when the configuration had a VLESS, VMess, Trojan, Shadowsocks, SOCKS or HTTP outbound. This version refuses the format in which XRAYUI saved their servers. Servers from subscriptions and the **Auto-fallback pool** had the same problem, as did the configuration files saved with **download JSON**. ([#485](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/485), [#493](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/493))
- With Xray-core 26.12.22 and an empty **Servers** list in the **DNS** section, Xray could not resolve domain names itself. With the **Domain strategy** `IPIfNonMatch` or `IPOnDemand`, routing rules by IP address were skipped, so a connection could take the wrong outbound.
- With **DNS leak protection** on, all DNS lookups left through the first proxy outbound, even when a routing rule for them named another one. Names that resolve only from the provider's network, such as the Wi-Fi calling gateway of a mobile operator, could not be resolved.
- A DNS inbound created by hand could cut the local network off from the internet, because the traffic of all devices was sent into it.
- DNS did not work in the local network when the configuration was edited by hand and its DNS inbound listened on `0.0.0.0`.
- The **DNS** section showed no warning when a server with domain rules also received all other names. This happens when it stands above the server without domain rules and **Skip fallback** is off.
- With **DNS leak protection** on, the first proxy outbound could not be deleted. The message named a hidden rule that the list of routing rules does not show.
- A DNS server that takes its domains from a routing rule could get the domains of another rule, when this rule was edited and the order of the rules then changed.
- Port hopping on Hysteria outbounds stopped without a message after an update to Xray-core 26.9.9 or later, until the next **Apply**. After that **Apply**, Xray did not start with an older version, which does not know the new setting.
- A Hysteria outbound with port hopping did not connect, or lost the connection at the first port change, when **Dealer Proxy** was set. With Xray-core 26.9.9 it also ignored **Interface**, **Mark** and **Send through**. A port list that Xray refuses, such as `20000:30000`, kept Xray from starting.
- **Apply** deleted the path, host and other transport settings when the configuration names the transport with the key `method`, as the current Xray documentation does, or with a name such as `websocket` or `mkcp`. With the name `splithttp`, the mode and the `extra` block were lost. Importing such an outbound had the same result. ([#498](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/498))
- An outbound written by hand or imported in the short format, with the server address directly in `settings`, opened with an empty server address. ([#493](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/493))
- Xray-core 26.12.22 did not start with some rarer settings either: a Hysteria bandwidth from 512 to 524 kbps, such as `0.5 mbps`, an XHTTP **Max POST size (bytes)** range that begins with 0, or the congestion control `brutal` left over from Hysteria on an XHTTP transport.
- Xray-core 26.4.25 and later did not start when the **Reverse Proxy** section had an entry.
- On a phone the top and the bottom of the **Logs** window were cut off, together with the title and the **Close** button. In other tall windows, such as the update window with a long changelog, the title and the buttons scrolled out of view with the content.

## [0.72.0] - 2026-12-17

### Added

- **Traffic statistics** in **General Options**. XRAYUI counts the traffic of every outbound, inbound and client that passes through Xray. A window on the main page shows it for today, the last 24 hours, or the last 7, 30 or 90 days.
- **download JSON** in the window of the client **QR** button saves a complete configuration file for that client, to run Xray-core on a computer without copying each setting by hand. It works for VLESS, VMess, Shadowsocks and Hysteria clients.
- **Interface** in **Transparent Proxy Settings** accepts names such as `wgc1`, so an outbound can be sent through a WireGuard or OpenVPN client of the router. It took only digits before. This field and **Outbound interface binding** of TUN inbounds suggest the router's network interfaces.
- **Target strategy** and **Remote DNS** on WireGuard outbounds, with Xray-core 26.9.30 and later. These versions ignore **Domain strategy**, so names in a private network behind the WireGuard server did not resolve. The next **Apply** moves a saved value to **Target strategy**, unless 0.71.0 has already removed it, and a preference for IPv4 or IPv6 also to **Domain Strategy** in **Transparent Proxy Settings**. ([#469](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/469), [#472](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/472))

### Changed

- **Xray Logs** and **SNI Logs** are one **Logs** window with tabs, search, filters and a pause button, newest entries first. The error log gives the entries of one connection one colour and lists the causes of an error line by line. An access log entry that no routing rule matched is marked **default** instead of **direct**.
- Xray 26.9.30 and later do not start with a Shadowsocks 2022 password of the wrong length, and the one XRAYUI offered for `2022-blake3-aes-128-gcm` was too long. A password that is too long is replaced with the key Xray made from it before, so devices with the old password keep working. The page shows unapplied changes until the next **Apply** saves the key. **Apply** stops with a message when a password is too short or, with these versions, when two clients of an inbound have the same email. ([#472](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/472))
- A fresh install gets Xray-core 26.11.9, the version this release was tested with. ([#472](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/472))
- The transport settings explain two requirements. With Xray 26.9.30 and later the **xicmp** finalmask needs **IP Addresses** when the server address is a domain, and a warning says so. The hints of the XHTTP padding, session and sequence settings say that they must be the same on the server and the client. ([#472](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/472), [#473](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/473))

### Removed

- The **newer than tested** note next to the **X-RAY Core** version. It appeared with every newer Xray-core, even when no setting was affected. ([#451](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/451))

### Fixed

- Share links and QR codes of VLESS and VMess clients could be incomplete or wrong. They left out transport settings such as the path, the host and the gRPC service name, so clients of those inbounds could not connect. A missing server name or short ID became the word "undefined", and VLESS links could contain the Vision **Flow** on inbounds where it cannot work. Some apps, and the import in XRAYUI itself, could not read the VMess links. ([#478](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/pull/478))
- A browser tab left open on the XRAYUI page could use more and more memory until it crashed, when some browser extensions such as Stylus or IDM Integration Module were installed. Each request to the router opened a hidden page, and the extensions kept those pages in memory. A failed request went unnoticed that way, so **Apply**, **General Options** and the geodata editor could reload the page without a message, and the changes were lost. ([#474](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/474))
- Trojan and VMess links were read wrongly. Trojan links without a `security` parameter, as some subscriptions export them, were imported without TLS, so their servers did not work and auto-fallback could keep switching between them. The server address inside VMess links was not read. A VMess outbound with a **Subscription URL** therefore moved to the first VMess server in the subscription when Xray started, and one in the **Auto-fallback pool** could switch to a server that another outbound already used. ([#477](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/477))
- Port hopping on a Hysteria outbound broke every connection with Xray 26.9.9 when **Hop Interval** was empty or 30 seconds, the default. ([#472](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/472))
- Starting or stopping **SNI Logs** reloaded the page, and changes that had not been applied were lost. The window also showed times in UTC, cleared the selected domains at every refresh and created a separate rule for each domain when several were added to a new rule. **SNI Logs** and **Xray Logs** could ask the router for the log again before the previous request had finished, which added load on the router.
- The window of the client **QR** button forgot a changed **Server Address**, such as a DDNS name, each time it was opened. The button was also shown on VMess outbounds, where its link had no port.
- A `policy` section written into the configuration by hand was ignored while **Check connection to xray server** or **Check clients online status** was on.
- Choosing a file that is not a readable image for a QR code import showed no error.
- The button that deletes a **UDP noise** entry and the hint of the REALITY **Private key** showed an internal name instead of text. ([#471](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/471))

### Security

- **hide sensitive data** left the **IP Addresses** of the **xicmp** finalmask readable, as well as domains and addresses in **xdns** and **udphop** finalmasks written by hand. IPv6 addresses that contain an IPv4 address or an interface name also stayed readable, for example in routing rules. ([#472](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/472))

## [0.71.0] - 2026-11-04

### Added

- **Auto-restart Xray if it stops** in **General Options**. After an unexpected stop, Xray is restarted within the chosen **Watchdog check interval** and the firewall rules are applied again. The wait between attempts doubles up to an hour, and **Max restart attempts** limits them (0 means no limit). A stop from the page or the command line is respected, and each automatic restart is written to the system log. ([#424](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/424))
- **Reassign…** in **Manage routing rules** moves all rules from one outbound or balancer to another, or replaces one inbound with another, disabled rules included. It can also remove an inbound from the rules before that inbound is deleted. A rule that lists only that inbound is left unchanged, because without it the rule would apply to traffic from every inbound. Deleting an outbound or inbound that rules still use points to **Reassign…**. ([#464](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/464))
- The outbound or balancer of a routing rule can be changed in its row, without opening the rule. ([#464](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/464))
- The update dialog lists recent XRAYUI releases, so an older version can be installed or the current one reinstalled. A downgrade asks for confirmation, because an older version may not understand settings saved by a newer one. ([#409](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/409))
- **TCP keepalive idle** and **TCP keepalive interval** in the **Transport** → **Sockopt** settings of inbounds and outbounds. Xray leaves keepalive off on inbound connections, so a client that vanished, such as a phone that lost signal, kept its connection open for hours and the router slowly ran out of memory. With values such as 300 and 30, such connections are closed in under 10 minutes. Values already set in `config.json` are shown too. ([#427](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/427))
- **Observatory type** in **Manage Balancers**: the observatory that **Check connection to xray server** sets up, or **burstObservatory** with its own probe address, network check, interval, sampling and timeout. A `burstObservatory` written into the configuration by hand is loaded and kept on save. Auto-fallback does not run with burstObservatory, because it reports no probe times. ([#416](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/416))
- **Use the router's CA store** in the TLS settings of an outbound, with Xray 26.10.21 and later. Since that version Xray trusts only its own built-in root CAs, so a server with a certificate from a CA known only to the router, such as a private CA, stops connecting after a core update. This option restores the old behaviour. ([#448](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/448))
- **Every 30 minutes** and **Every hour** for **Auto-refresh subscriptions**. The hint explains what a refresh updates: outbounds in the **Auto-fallback pool** only while **Auto-fallback** is on, and outbounds with a **Subscription URL** only when Xray starts. ([#439](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/439))
- **Header obfuscation** with **Request path** and **Host** for the TCP transport, and **Authority** and **Multi mode** for gRPC outbounds.
- **Unprivileged ICMP Socket** and **IP Addresses** for the **xicmp** finalmask, the settings that Xray-core 26.6.1 and later read. Entries that are not IP addresses are flagged and left out, because Xray does not start with them. ([#443](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/443))
- The **X-RAY Core** version shows **newer than tested** when the installed Xray-core is newer than the version this XRAYUI release was tested with. ([#451](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/451))

### Changed

- A fresh install gets Xray-core 26.9.9, the version this release was tested with, instead of the newest one. Newer Xray-core releases often rename or drop settings, and Xray ignores those without an error. `xrayui update xray latest` and the **X-RAY Core** version dialog still install any release. ([#451](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/451))
- Each new Xray-core release is checked automatically for settings it renamed or dropped, before XRAYUI is tested with it. ([#450](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/450))
- **Apply** stops with a message naming the outbound when a VLESS or Trojan outbound has no TLS or REALITY and its server address is public, because Xray 26.9.9 and later refuse to start with it. For VLESS, VLESS Encryption is enough. Since Xray 26.10.31 only 10.x, 172.16-31.x, 192.168.x, fc00::/7, loopback and link-local addresses count as private, so a CGNAT address such as Tailscale's 100.x needs TLS or REALITY too. Local names such as `nas` or `router.lan` are allowed. ([#447](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/447))
- XHTTP settings that Xray ignored before take effect after the first **Apply** on this version. **Apply** stops with a message naming the inbound or outbound when an XHTTP setting cannot work in its **Transfer Mode**, such as GET without packet-up.
- The Shadowsocks methods `none` and `plain` are offered only for outbounds, and only with Xray older than 26.7.11. An outbound or inbound client that still uses one where Xray rejects it stops **Apply** with a message naming it. Share links and subscription servers without encryption are refused with a message, and auto-fallback and **Subscription URL** outbounds skip them. ([#442](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/442))
- An empty VMess security means `auto` on every Xray version. With Xray 26.7.11 and later, `none` and `zero` are not offered and are saved as `auto`. ([#442](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/442))
- WireGuard inbounds have **No kernel TUN** instead of **KERNEL Mode**, as outbounds do. An inbound with kernel mode turned off keeps it off. **Domain strategy** on WireGuard outbounds is shown only with Xray older than 26.9.30. The next **Apply** writes the keys Xray reads. ([#444](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/444))
- Port hopping on Hysteria outbounds is saved where the installed Xray-core reads it, from 26.9.9 on as the `udphop` finalmask. Existing settings move there on the next **Apply**, and importing a `hy2://` link keeps its port range. ([#441](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/441))
- The **xdns** finalmask is offered only for Xray-core older than 26.4.13. ([#443](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/443))
- Deleting the last outbound a balancer selects is refused when the balancer has no fallback outbound. **Apply** asks for confirmation when a balancer selects no outbound and has no fallback outbound, for example because of a typo in its selector. ([#467](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/467))
- A renamed outbound or inbound gets its old tag back when another one already uses the new tag. ([#464](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/464))
- An outbound that another outbound uses as its **Dealer Proxy** cannot be deleted, because the other outbound would stop connecting. ([#464](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/464))
- When auto-fallback finds no working server in the pool, it can fetch the subscription sources again after 15 minutes instead of an hour. A server the provider replaced after a ban is picked up sooner. ([#439](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/439))
- The system log gives Xray's reason, such as a VLESS server without TLS, when auto-fallback or a scheduled subscription update skips a server that the installed Xray rejects. ([#447](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/447))
- The system log warns when the firmware's **Parental Control** or **Network Services Filter** is on. Neither applies to devices whose traffic goes through Xray. The Bypass/Redirect Policy documentation explains how to keep a schedule working. ([#415](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/415))
- Importing a link keeps the XHTTP settings from its `extra` parameter, and most **Performance Tuning** fields accept a range such as `1000-2000`.

### Removed

- Settings that Xray no longer reads, so changing them had no effect: inbound **port allocation**, **Domain matcher** in routing and in routing rules, and **TCP No Delay** in Sockopt. **ECH Force Query** in TLS settings and **UDP over TCP** on Shadowsocks outbounds are shown only with Xray older than 26.6.22. The next **Apply** drops these keys from the Xray configuration. ([#445](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/445))
- **Workers** on WireGuard outbounds, which Xray no longer reads. ([#444](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/444))
- **Enable UDP Hop** on Hysteria inbounds, where it never had an effect. ([#441](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/441))

### Fixed

- Renaming an outbound or inbound changed the routing rules with every key pressed, so a tag typed on the way to the new name could merge another outbound's rules into it. Disabled rules, a balancer's fallback outbound and the **Dealer Proxy** of chained outbounds kept the old name. ([#464](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/464))
- **Stop** could leave a second copy of Xray running, such as one started at boot by an old Entware Xray package, so the page still showed Xray as running.
- A stopped Xray could start again by itself when a subscription update or auto-fallback changed a server in the **Auto-fallback pool**.
- With **Check clients online status** turned on, the page could show a stopped Xray as running.
- With **Check clients online status** on and **Check connection to xray server** off, Xray sent a health check through every outbound at each probe interval, though nothing used the results. Idle and reserve outbounds kept connecting to their servers. ([#466](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/466))
- Deleting the last outbound a balancer selects was allowed. Without a fallback outbound, Xray then sends that balancer's traffic through the first outbound in the list, which may be `direct`. ([#467](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/467))
- A `burstObservatory` added to the configuration by hand ran next to the observatory XRAYUI adds for **Check connection to xray server**, so balancers could use the wrong results.
- Xray did not start with a Shadowsocks outbound set to `none` or `plain` on Xray 26.7.11 and later, or with a Shadowsocks inbound client set to either method on any version. ([#442](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/442))
- A VMess outbound set to `none` or `zero` silently used `auto` on Xray 26.7.11 and later. One with no security chosen, or imported from a link without one, was saved as `none`, which turned encryption off on older Xray. ([#442](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/442))
- WireGuard settings that Xray no longer reads looked active but did nothing. ([#444](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/444))
- Port hopping (**Enable UDP Hop**) on Hysteria outbounds did nothing with Xray-core 26.3.23 and later, because it was saved where only older cores read it. ([#441](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/441))
- Xray ignored the XHTTP padding obfuscation, **Uplink HTTP method**, session, sequence and uplink data settings whenever another option such as **Uplink/Downlink Separation**, **XMUX Settings** or **Performance Tuning** was set. With Xray 26.6.22 and later, **Session ID placement** was ignored in every case. ([#421](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/421))
- Split XHTTP connections with **Uplink/Downlink Separation** failed against servers that require padding obfuscation, because padding could not be set for the download connection. An empty **Download Server Port** made Xray connect to port 0. ([#420](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/420))
- **Transfer Mode** offered no **packet-up**, so GET as **Uplink HTTP method** could stop Xray from starting. ([#421](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/421))
- TCP outbounds with HTTP header obfuscation (`headerType=http`) lost the header on import and save, so the server reset every connection. ([#417](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/417))
- Imported gRPC links lost their **Service name**, and HTTPUpgrade links their path and host. ([#423](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/423))
- **Accept PROXY protocol** on TCP inbounds was not saved.
- Choosing **xicmp** as the finalmask type saved nothing, and **xdns** saved a `domain` that Xray-core 26.4.13 and later refuse to start with. ([#443](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/443))
- Finalmasks set in `config.json` by hand that XRAYUI has no editor for, such as `realm` or `filter`, were removed on save.

## [0.70.2] - 2026-09-28

### Added

- The **Outbounds** list marks in purple the outbound a balancer sends new connections to, and the balancer list and routing rules show it too. For **random** and **roundRobin** balancers, which spread connections, every outbound taking part is marked. This requires **Check connection to xray server**.

### Changed

- When the Xray core is missing or cannot run, its version shows **not installed** or **not working**, with the reason on hover and in the system log. ([#411](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/411))

### Fixed

- Xray did not start with a **leastPing** or **leastLoad** balancer, or with any balancer that has a fallback outbound, while **Check connection to xray server** and **Check clients online status** were both off. The configuration check also reported an error for such balancers even while Xray ran fine.
- The outbound status dots kept showing the last result after Xray stopped outside the page, for example after a crash.
- A failed Xray core update could leave Xray stopped while still reporting success.
- The Xray core version showed as 0.0.0 when the core was missing or could not run. ([#411](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/411))
- Installation reported success even when the Xray core could not be downloaded.
- When the core version could not be detected, **Apply** could save settings that newer Xray versions refuse to start with.

## [0.70.1] - 2026-09-27

### Changed

- A **Redirect/Bypass policy** for all devices is skipped and noted in the log when its mode differs from the first such policy.

### Fixed

- With several **Redirect/Bypass policies** for all devices, only the first one worked, so traffic from the others skipped Xray and routing rules seemed to stop working after updating to 0.70.0.
- A custom geodata list (`ext:xrayui:`) could be saved in a rule's target or source IP list. Custom lists hold domains only, so it never matched anything there and filled the Xray error log with `ignore invalid IP byte slice` lines.

## [0.70.0] - 2026-09-26

### Added

- A note under **Apply** shows changes that have not been applied yet. **Start**, **Restart**, **Stop** and leaving the page ask first instead of silently dropping them.

### Changed

- Auto-fallback checks servers before and after a switch, and skips recently failed ones.
- Scheduled subscription updates apply a provider's changed server keys or addresses to outbounds in the **Auto-fallback pool**.
- When a subscription update fails, the last good server list and the working server are kept.
- Offline outbounds show a red dot instead of a yellow one, and hovering over it shows the delay or the error. The outbound editor shows which subscription server is in use and warns when auto-fallback is turned off in **General Options**.
- DNS restarts less often, and comes back within a second or two instead of about ten when the rules have not changed.
- With **DNS bypass (ipset)**, entries that are not supported, such as `regexp:`, are listed in the log.
- On Xray-core 26.4.13 and newer, the mKCP settings show the options that version uses.

### Fixed

- Auto-fallback only worked while the XRAYUI page was open, and stopped for good after its first Xray restart. Pressing **Apply** on a page opened before a switch put the dead server back.
- Auto-fallback switched blindly to the next server, including dead ones, fake "expired" or "traffic left" entries and links the installed Xray cannot use.
- With several outbounds in the **Auto-fallback pool**, two could end up on the same server, and every switch wiped settings such as Mux and Send through. ([#343](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/343))
- Auto-fallback and **Subscription URL** outbounds could pick a subscription entry pointing back at the router itself, which could use up all memory and freeze the router.
- A failed subscription update emptied the server list. A **Subscription URL** outbound could stop Xray from starting when its subscription was unreachable, or get a fake "expired" entry.
- **Subscription URL** outbounds were not updated from large subscriptions (about 400 servers or more) or with a large configuration, and auto-fallback did not work when one server type had that many.
- On some routers, most subscriptions returned no servers, and VMess and some Shadowsocks servers were skipped or imported broken. ([#405](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/405))
- Several kinds of subscription links were imported incorrectly or could not be used, including Hysteria, mKCP, Trojan with TLS, gRPC, HTTPUpgrade, IPv6 addresses, and names or passwords with special characters.
- Rotation filters did not work on the router: a single keyword was ignored, and matching missed different letter case and non-Latin names.
- Proxy rules could vanish after the router reconnected or rebuilt its firewall, most often with IPv6 enabled, so LAN traffic skipped the proxy until the next Xray restart.
- A transparent inbound set to TCP only broke all UDP traffic of LAN devices, such as games and calls, instead of letting it go direct.
- With a server inbound on port 443, HTTPS from LAN devices bypassed the proxy.
- Bypass and redirect policies did not always work as described. A device redirected with excluded ports lost its other TCP traffic, a single-device policy switched off an "all devices" policy, a bypassed device still had its UDP proxied, and policies with more than 15 ports were ignored.
- The device list in **Redirect/Bypass policies** showed devices that had left the network as online, so **Show all** changed nothing, and Wi-Fi devices were never marked.
- **Block QUIC** also blocked incoming UDP port 443, breaking QUIC-based server inbounds and port forwards on that port.
- An inbound listening on `127.0.0.1` got no traffic when another transparent inbound was listed after it, and one listening on `::` got no IPv4 traffic.
- With **DNS bypass (ipset)** set to redirect, sites from proxy rules often went direct for a long time after a restart, reboot or reconnect. ([#282](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/282))
- With **DNS bypass (ipset)**, a domain with non-Latin letters in a rule or a geosite list stopped the router's DNS from starting.
- With **DNS bypass (ipset)**, large country lists such as `geoip:us`, some geosite sites and custom `ext:` entries were silently skipped, and a direct outbound lost its fragment, noises or bound interface settings.
- Automatic geodata updates stopped after their first run, and the nightly update restarted Xray even when nothing had changed. A failed download could replace the geodata files with an error page, or keep other changed **General Options** from being applied.
- The XRAYUI page could open as a blank white screen because of certain network devices (such as some IP cameras), quotes or backslashes in device names or other add-ons' settings, or a missing add-on settings file.
- Certain server, certificate or website names seen in the logs could freeze the router's whole web interface for several minutes while the XRAYUI page, the log viewer or the SNI log was open.
- With a large configuration, updating XRAYUI, saving **General Options** or pressing **Apply** could empty the Xray configuration file, so Xray no longer started. Very large configurations and custom geodata lists also could not be saved, and **Check connection to xray server** could not be turned on.
- On some routers, **Apply** failed with an upload error, saving **General Options** reset every option while still reporting success, and the **Profile manager**, backup and custom geodata lists stayed empty. ([#405](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/405))
- In rare cases, saving from a page opened as another action finished erased the settings of all add-ons and stopped Xray from starting with the router. A scheduled subscription update running during **Apply** or Save could also swallow the change.
- In simple mode, **Apply** removed device policies and other routing settings when both domain lists were empty.
- The loading screen could stay forever when **Apply** failed, and errors at the end of **Apply** or a **General Options** save disappeared before they could be read.
- After servers were loaded from a long subscription list, TLS ping and generating ECH or WireGuard keys could fail until the page was reloaded.
- mKCP with both a packet header and a seed did not connect on Xray-core 26.6.22 and newer, including servers from subscriptions. A configuration saved earlier needs **Apply** once, and when both ends use XRAYUI, both need updating.
- Clearing an mKCP number field such as **MTU** stopped Xray from starting.
- Downloading a backup failed after a router restart.
- With **Hide sensitive data** turned off, the configuration viewer showed stray program code.

### Security

- Backups could be downloaded from the router's web address without logging in.
- Crafted text could run page code in the log viewer's **raw** view, in release notes from a GitHub proxy mirror, and in the DNS server rules list.
- A custom geodata list name could point outside its folder, so saving or deleting a list could write or remove other files on the router.
- With IPv6 enabled, a server inbound's port was opened on every device in the LAN, not only on the router.
- **Hide sensitive data** in the configuration viewer missed several private details, such as the full server links of outbounds in the **Auto-fallback pool** and proxy addresses repeated in routing rules.

## [0.69.1] - 2026-09-01

### Added

- **TUN routing** in **General Options**, shown once a TUN inbound exists. **Full** sets up the interface and routes LAN traffic through the tunnel, as before. **Interface only** creates the interface and leaves routing untouched, for setups where another tool, such as [B4](https://docs.b4core.app/), decides what goes into the tunnel.
- **DNS servers**, **Outbound interface binding**, **Interface description** and **User level** for TUN inbounds.
- **Fetch from server** next to the pinned certificate box in the TLS settings reads the server's certificate chain and offers the certificates to pin, so the hash does not have to be found and pasted by hand. ([#391](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/391))

### Changed

- TUN inbound settings match what Xray itself offers: **IP addresses** and **Routes** were renamed, the latter to **Auto system routes**. Existing settings are moved over on the next start, after a backup.
- The inbound **Listen** field, the SOCKS **Local IP address** field and the DNS **Client IP** field accept IPv6 addresses, with or without square brackets. Thanks to [@xxhhlk](https://github.com/xxhhlk). ([#386](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/pull/386))
- The log rotation error in the router log contains the real exit code and logrotate's own explanation. ([#389](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/389))

### Removed

- The **splithttp** transport, which Xray renamed to **xhttp**. It was the same transport listed twice, and choosing it showed an empty settings page. Existing settings move to **xhttp** without any action.
- **Enable GSO** on TUN inbounds. Xray never offered that setting, so it had no effect.

### Fixed

- Restarting Xray sometimes left the connection down, even though the page reported success. ([#384](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/pull/384))
- VLESS servers with **VLESS Encryption** never connected when they came from a subscription or from a link in an outbound's **Subscription URL** field, because the encryption key was replaced with `none`. ([#383](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/383))
- Opening a VLESS client of an outbound for editing erased its **VLESS Encryption** key, so the connection failed after the next **Apply**.
- TLS servers taken from a subscription lost their server name, fingerprint and ALPN, so they connected with the wrong details or not at all.
- Subscriptions from providers that always compress their answer came back empty. ([#396](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/pull/396))
- Subscription links whose settings contained an `=` sign were cut short.
- Restoring a backup did not switch to the configuration profile saved in it. The restored profile was shown as selected, but the page and Xray kept using the previous one. ([#378](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/378))
- The routing rules ticked for a server in **DNS** → **Servers** → **Advanced** were lost on every **Apply**.
- Opening **Advanced** to add a DNS server right after editing an existing one could overwrite the edited server.
- A DNS server attached to a routing rule that was later disabled or deleted turned into a catch-all resolver answering every lookup.
- Custom headers of an **XHTTP** transport were ignored by Xray as soon as any of its performance or XMUX settings changed.
- **Routes** on a TUN inbound sent those networks around the tunnel instead of into it, the opposite of what its help text described.
- Stopping Xray left TUN routing rules behind on the router, where they accumulated over time.
- A TUN interface named anything other than `xray0` stayed up after Xray stopped.
- Turning off only one of the two Xray logs (access or error) broke log rotation, so the remaining log was never rotated and the router log got a rotation failure every 15 minutes. ([#389](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/389))
- A failed log rotation was reported as `logrotate failed with exit code 0`, which hid the real cause. ([#389](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/389))
- The page loaded an uncompressed script of about 3 MB instead of 1.7 MB.

## [0.68.2] - 2026-07-07

### Fixed

- Deleting an outbound that a balancer used as its fallback left the deleted tag in the configuration and quietly broke routing. ([#357](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/357))

## [0.68.1] - 2026-07-07

### Added

- **DNS leak protection** in the DNS settings. It sets up everything needed for lookups to be answered by Xray instead of leaking to the provider, without a hand-built DNS inbound. The DNS servers stay a free choice, and the normal routing rules decide which tunnel lookups exit through. A warning shows when no fallback server is set.
- **Import mode** in the import dialog. Besides adding a new connection or doing a complete setup, an import can replace an existing connection and keep all routing rules and other settings. This helps when a VPN server changes. ([#370](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/370))
- **Observatory probe interval** in **General Options**, visible when **Check connection** is enabled. The default is 30 seconds, and a higher value is possible on routers with little memory. Before, Xray probed every outbound every 10 seconds, which could slowly use up the memory with many or unreachable outbounds.
- More GitHub proxy mirrors in **General Options**, for regions where GitHub is blocked. ([#358](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/pull/358))

### Changed

- The default browser fingerprint is **firefox** instead of **chrome**, because the chrome fingerprint causes stalled connections on some networks, notably in Russia since June 2026. This applies to imported Reality links without a fingerprint and to links and QR codes generated for clients. A fingerprint set in a link is respected. If a connection hangs with chrome, the fingerprint can be changed in the outbound's security settings. ([#361](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/361))
- **Allow insecure** is hidden and left out of the configuration with Xray-core 26.3.27 or newer, which removed that option. ([#359](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/359))
- **Prevent DNS leaks** applies only to traffic of LAN devices on routers that cannot exempt Xray's own lookups. ([#362](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/362))

### Fixed

- **Regenerate** for Reality keys did nothing, and the private and public key fields stayed empty. ([#67](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/67))
- With **Prevent DNS leaks** enabled, Xray could not connect to servers configured by domain name, such as `node.example.com`, and failed with `operation not permitted` on DNS lookups. ([#362](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/362))
- With **Prevent DNS leaks** enabled, WireGuard and other outbounds could fail with `failed to lookup DNS` a few seconds after Xray started, because Xray's queries to the router's own DNS were blocked.
- **Allow insecure** on an outbound, set directly or by an imported link, stopped Xray from starting with Xray-core 26.3.27 or newer. ([#359](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/359))
- mKCP transports did not start on newer Xray-core and failed with `The feature mkcp header & seed has been removed and migrated to finalmask`.
- Pinned certificate hashes were saved in a format Xray-core does not read, so certificate pinning never took effect.
- The **After firewall cleanup** hook script never ran when Xray stopped. Thanks to [@xxhhlk](https://github.com/xxhhlk). ([#353](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/pull/353))
- Importing a link without a transport, which most links omit, created an outbound without its protocol and network labels until the page was reloaded. ([#369](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/369))
- The routing rules count showed all rules as enabled after the page loaded, for example "12" instead of "10/12", until the rules dialog had been opened.
- With the page open on a slow or busy router, connection status checks could overlap, pile up and use more and more memory.
- The DNS leaks guide described a **Route DNS through** selector that does not exist. DNS queries go through the first proxy outbound, and reordering the outbounds picks a different tunnel.

## [0.67.0] - 2026-05-25

### Added

- **No kernel TUN** in the WireGuard outbound settings, for routers where WireGuard fails to start.
- Russian, Ukrainian, German and Simplified Chinese translations of the WireGuard outbound settings.

### Changed

- Configurations are compressed before they are uploaded to the router, and very large ones are uploaded in parts, so there is effectively no size limit.
- Large downloads during installation and updates are stored on the USB drive instead of in the router's memory.
- Duplicate firewall rules left by earlier versions are cleaned up automatically.

### Fixed

- Devices connected to a Guest WiFi network could not open websites while Xray was running. ([#336](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/336))
- WireGuard outbounds did not work on some routers, such as the ASUS GT-BE98 Pro.
- Importing some Hysteria2 links lost the part of the password before a colon, so the connection failed to authenticate.
- Hysteria2 speed and congestion control settings had no effect with Xray 26.3.27 or newer. After the update, the speed (up/down) and congestion values have to be entered again once. ([#347](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/347))
- Installing or updating XRAYUI could run routers with little RAM out of memory.
- The XRAYUI update check and the Xray-core version list ignored the GitHub proxy set in **General Options**, so they failed silently where GitHub is blocked.
- **Apply** could fail with "Configuration is too large to submit" for a large configuration.
- Restarting or reconfiguring the firewall could leave duplicate rules behind that piled up over time.

## [0.66.5] - 2026-04-12

### Fixed

- Leftover backup files in `/jffs/.asdbk/` could slowly fill up the router's `/jffs` storage.

## [0.66.4] - 2026-04-10

### Fixed

- The page stopped loading on some Gnuton and third-party firmware builds, because Entware programs such as `jq` and `xray` loaded the firmware's libraries and crashed. ([#335](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/335))

## [0.66.3] - 2026-04-07

### Fixed

- The DNS ipset modes `redirect` and `bypass` stopped working after a restart of dnsmasq or Xray on routers that also run Diversion or other add-ons that modify dnsmasq, so traffic was not routed through the proxy.
- Domains starting with a digit, such as `2ip.io` or `3com.com`, were treated as IP addresses and ignored by the ipset feature.
- The `Country.mmdb` download did not use the configured GitHub proxy, so it was slow or failed in some regions.

## [0.66.2] - 2026-04-05

### Fixed

- Auto-fallback and subscription refresh could switch to the wrong server, for example to a German one instead of the selected Estonian one.

## [0.66.1] - 2026-04-02

### Fixed

- The DNS ipset mode `redirect` did not collect IPv6 addresses for `geosite:` domains, so all IPv6 traffic bypassed the proxy on routers with native IPv6.

## [0.66.0] - 2026-04-02

### Added

- Load balancers spread traffic across several proxy servers and can fall back to a backup when a server goes down. They are set up in **Routing** and assigned to rules instead of a single outbound.
- Hysteria2 inbounds with client management, QR codes and `hy2://` links. The Hysteria transport has masquerade (file, proxy or string) and UDP idle timeout settings.
- All FinalMask obfuscation types of the latest Xray-core, including `noise`, `fragment`, `header-custom`, `header-dns`, `xdns`, `xicmp`, `mkcp-aes128gcm` and the legacy mKCP header types. QUIC parameters (congestion control, brutal mode, UDP port hopping, window tuning) are supported too.
- **Block QUIC** in the DNS section of the general settings prevents IP address leaks through the QUIC protocol.
- An optional name for a new backup, which becomes part of its file name, as in `xrayui-20260402-143022-before-update.tar.gz`.

### Fixed

- Xray-core rejected configurations with a WireGuard outbound, because its private key was saved under the wrong name.
- Xray-core rejected VLESS inbound clients without a flow, for example with XHTTP, with "flow doesn't support none in this version".
- IPv6 traffic could bypass the proxy in some cases because of a missing firewall rule.
- The QR code for VLESS clients always contained `type=tcp`, whatever the transport.
- Loading a configuration with VLESS or VMess inbound clients could fail with "normalize is not a function".

## [0.65.0] - 2026-02-22

### Added

- **+ Rule** on any domain in the SNI logs adds it to an existing routing rule or to a new one. Several domains can be added at once.
- Rotation filters for subscriptions. Comma-separated keywords, such as `Canada, Denmark`, limit auto-fallback to matching servers. Without filters, or when nothing matches, the full pool is used.
- XHTTP **Anti-Detection** settings: padding obfuscation, uplink HTTP method, and session, sequence and uplink data placement. They help against fingerprinting by CDNs. The existing stream tuning and multiplexing settings moved to the **Performance** and **XMUX** dialogs.
- The address that the connection check probes can be changed in the general settings. It must return HTTP 204. Before, it was always `https://www.google.com/generate_204`.

### Changed

- The SNI logs have three views: **By Device** groups domains per LAN device, **By Domain** shows hit counts, protocols and devices, and **Live Stream** shows the log in real time. Statistics include the top domain and the most active device, and the CSV export follows the current view.
- Auto-fallback switches servers through the Xray API instead of a full restart, which cuts the downtime from about 15 seconds to almost none. Without the API, it falls back to a full restart.
- Auto-fallback options show an explanation instead of being hidden when the Xray connection check is off.
- The access log viewer shows the original IP address next to the resolved domain when dnsmasq name resolution is on. A click on the domain switches between the two.
- The access log viewer hides internal metrics traffic (`sys:metrics_in -> sys:metrics_out`).

### Fixed

- Auto-fallback health checks could report a dead server as reachable.
- Auto-fallback rejected every candidate server, so it never switched.
- Subscription pool settings were lost after restarting Xray.
- Subscription sources could not be cleared: after removing all URLs and saving, the previous values came back, and the subscription data file stayed on the router.

## [0.64.1] - 2026-02-21

### Added

- Auto-fallback. XRAYUI checks the active proxy periodically and switches to the next working server of the subscription pool when the connection is blocked. Routing rules and DNS settings stay intact.
- An **Auto-fallback** checkbox on each outbound, which links it to the subscription pool after a server was selected from the subscription list.
- A health check interval of 2, 5 or 10 minutes. A built-in limit prevents constant switching when no server is available.
- Automatic subscription refresh every 3, 6 or 12 hours.
- Encrypted Client Hello (ECH) in **Transport** → **Security** → **TLS**. Server keys can be generated in the UI, and the client side has a config list and a query strategy.

### Fixed

- The subscription list in the outbound settings did not load reliably after fetching the subscription sources.
- Subscriptions from panels that require device identification, such as Remnawave or V2Board, could fail silently.

## [0.63.7] - 2026-02-09

### Fixed

- Xray did not work after a scheduled or manual reboot on some slow routers, such as the RT-AX58U.
- TUN inbounds failed silently on routers that do not load the TUN kernel module by default.

## [0.63.5] - 2026-02-04

### Fixed

- Script files in `/jffs/scripts/` lost their execute permission after an update or reinstall.
- Firewall rules were not set up correctly after a router reboot since 0.63.4.

## [0.63.4] - 2026-01-25

### Added

- Full routing for TUN inbounds. XRAYUI assigns the IP addresses of the TUN interface, routes LAN traffic through the tunnel and keeps the VPN server addresses outside it to prevent connection loops. Everything is cleaned up when Xray stops.

### Changed

- The import wizard has one **Routing mode** selector instead of the "Keep existing rules", "Unblock" and "Don't break" options.

### Removed

- The selection of individual services (YouTube, Google and others) during import. The "Basic bypass" preset covers common services instead.

### Fixed

- Tags of imported links showed encoded characters.
- Hysteria Salamander obfuscation did not work after importing subscription links. ([#275](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/275))
- Xray was started twice after a router reboot. ([#273](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/273))

## [0.62.3] - 2026-01-19

### Added

- Hysteria subscription links (`hysteria://`, `hy2://`, `hysteria2://`).
- All congestion control algorithms for the Hysteria transport: `auto`, `reno`, `bbr`, `brutal` and `force-brutal`.

### Removed

- The Hysteria version selector, because Xray-core supports only Hysteria 2.

### Fixed

- Hysteria outbounds did not save the version field correctly and kept empty values in the configuration.
- QR codes for Shadowsocks 2022 with several users lacked the server credentials, so mobile apps such as Hiddify could not connect without manual edits.

## [0.62.2] - 2026-01-19

### Added

- `proxy.lavrush.in` in the list of GitHub proxies.

### Fixed

- Shadowsocks 2022 with several users did not work, because the methods of the server and the clients were saved incorrectly.
- Switching the Xray version tried to download from an invalid address when no GitHub proxy was set.

## [0.62.1] - 2026-01-17

### Added

- TUN inbounds, which route raw network traffic through Xray for devices and applications without proxy support.
- The Hysteria outbound protocol and transport (versions 1 and 2), and import of `hy2://` and `hysteria://` links with TLS and Salamander obfuscation.
- **Uplink/Downlink Separation** for XHTTP outbounds.
- Certificate pinning (`PinnedPeerCertificateSha256`) in the TLS settings of outbounds.
- Editable server address and connection name for QR codes, for example for a DDNS name. ([#262](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/262))
- The full connection URL next to the QR code, ready to copy. ([#261](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/261))
- Russian, Ukrainian, German and Chinese translations of the Shadowsocks inbound.

### Changed

- Geodata files are updated automatically when the geosite or geoip URL changes in the general settings.

### Fixed

- Backup files piled up in `/jffs/.asdbk/` and could fill the JFFS partition.
- Shadowsocks 2022 inbounds failed with "unsupported cipher method". ([#259](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/259))
- QR codes for Shadowsocks inbounds did not contain a valid Shadowsocks link. ([#260](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/260))

## [0.61.0] - 2025-10-25

### Added

- [B4SNI](https://github.com/DanielLavrushin/b4sni) support, a new way to monitor the server names (SNI) that devices connect to.
- Guides for [routing rules](https://daniellavrushin.github.io/asuswrt-merlin-xrayui/en/routing), [inspecting geosite and GeoIP databases with v2dat](https://daniellavrushin.github.io/asuswrt-merlin-xrayui/en/v2dat) and [inspecting SNI with b4sni](https://daniellavrushin.github.io/asuswrt-merlin-xrayui/en/b4sni).

### Changed

- Uninstalling asks whether to remove `/opt/etc/xrayui.conf`.

### Fixed

- Logrotate filled the system log with errors when the Xray logs were turned off.
- IP addresses in the logs were not resolved to domains when `dnsmasq.conf.add` set a custom dnsmasq log location.
- The Scribe integration caused unnecessary warnings while it was turned off.

## [0.60.0] - 2025-09-08

### Added

- The `url:` prefix in custom geosite files fetches a domain list from an address and includes it when the file is compiled. See the [documentation](https://daniellavrushin.github.io/asuswrt-merlin-xrayui/en/custom-geodata#interface-overview).

### Changed

- Updating the geodata files, manually or automatically, also recompiles [custom geodata files](https://daniellavrushin.github.io/asuswrt-merlin-xrayui/en/custom-geodata), so remote lists stay current.

## [0.59.2] - 2025-09-07

### Fixed

- In ipset `redirect` mode, IP addresses from the routing rules were not added to the ipset.
- `DIVERT` rules stayed in the mangle table after the firewall cleanup.

## [0.59.0] - 2025-08-23

### Added

- **Reality TLS Scanner** (RTLS) under **Outbounds** finds usable REALITY endpoints by probing domains, IP addresses and CIDR ranges. See the [manual](https://daniellavrushin.github.io/asuswrt-merlin-xrayui/en/rtls-scanner).

### Changed

- The backup list shows the newest backup first.

### Fixed

- IPv6 firewall rules were added more than once, and IPv4 and IPv6 addresses could end up in each other's rules.
- Hook scripts were not removed when their fields were cleared, and the page showed `null` after a reload.

## [0.58.4] - 2025-08-18

### Changed

- TUF and ROG styles are not applied on Gnuton firmware.

### Fixed

- IPv4 and IPv6 addresses were mixed up in the TPROXY firewall rules, which caused `invalid mask '64'` and `getaddrinfo` errors and broke the connection to the Xray server on networks that prefer IPv6. ([#226](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/226))

## [0.58.3] - 2025-08-17

### Added

- Counters of active and total rules and policies.

### Fixed

- DoH entries in the access log were not parsed correctly.
- Sockopt settings of an outbound with a subscription were lost after applying changes.

## [0.58.1] - 2025-08-05

### Added

- **Integrate XRAYUI logs with Scribe** under **General Settings** → **Logs** sends the XRAYUI log to Scribe, where it gets its own section in the System Log menu when the Scribe UI is enabled. The option is available only when Scribe is installed.
- **Prevent DNS leaks** under **General Options** → **DNS** sends DNS only through Xray and turns off other system resolvers. It needs a DNS inbound, which has to be configured first. See the [guide](https://daniellavrushin.github.io/asuswrt-merlin-xrayui/en/dns-leak).

### Changed

- The Xray configuration is saved as a file instead of being copied to the clipboard, which makes it easier to share.

### Fixed

- Device policies did not cover all edge cases.

## [0.57.1] - 2025-08-01

### Fixed

- In ipset `redirect` mode, domains from rules that point to a blackhole outbound were not handled correctly.
- GeoIP subnet lists, especially large ones, were not loaded into the ipset correctly.

## [0.57.0] - 2025-07-30

### Added

- Autocomplete for `geosite:`, `geoip:` and `ext:xrayui:` tags in routing rules, based on the installed geodata files.
- IP ranges from `geoip:` rules are added to the ipset along with domains, in both `redirect` and `bypass` mode.

### Changed

- Applying the ipset rules takes about a second instead of a minute or more.

## [0.56.2] - 2025-07-29

### Changed

- Blocked domains are left out of the ipset in `redirect` mode, which speeds up the start.
- The device list in the **Redirect/Bypass policies** window was improved.

### Fixed

- Installation did not add the missing `base64` tool on some routers.
- Shadowsocks subscriptions were not parsed correctly in **Outbounds**.

## [0.56.1] - 2025-07-27

### Added

- **Subscriptions** tab in **General Options** for subscription sources with one or more outbound links (`ss://`, `vmess://`, `vless://`), plain or Base64-encoded. **Fetch** loads the links, and the outbound window then offers them in a list.
- JSON and Base64 subscription links in the outbound window, for VLESS, VMess, Trojan and Shadowsocks.
- An outbound can be selected as `DealerProxy` in the **Sockopt** (transparent proxy) window.
- **Keep my rules and policies** in the import window keeps the existing routing rules.

### Changed

- The import window handles JSON files and QR codes better and shows clearer errors.
- The configuration size shown on the page is more accurate.
- The **Sockopt** window is translated into several languages.

### Fixed

- The XHTTP transport was not saved to the configuration. ([#180](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/180))
- **Complete setup** in the import window was broken.
- Importing a link with incomplete parameters failed.
- Not all devices were listed in **Routing Policies**. ([#190](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/190))

## [0.55.0] - 2025-07-24

### Added

- **Rules Filter** in the bottom-left corner of the **Routing Rules** window finds a rule in the list.
- **Time Delay** in **General Settings** postpones the heavy XRAYUI work after Xray starts, to reduce CPU spikes. The default is 10 seconds, and 10 to 20 seconds are recommended for low-end and mid-range routers.

### Changed

- Xray runs with low CPU and disk priority (`nice -n 19`, `ionice -c3`), so other services keep running smoothly.
- Extracting geosite files is about 20 times faster with [v2dat 2.0.0](https://github.com/DanielLavrushin/v2dat/releases/tag/v2.0.0).
- Policies were reworked for better routing.
- The `flow` of a VLESS outbound is left out of the configuration when it is set to `none`.

### Fixed

- Checkboxes inside draggable rows could not be tapped on mobile devices.

## [0.54.1] - 2025-07-23

### Fixed

- Xray did not work in `REDIRECT` mode.
- The HTTPUpgrade network type could not be saved from the **Transport** window.

## [0.54.0] - 2025-07-22

### Added

- Broadcast packets and UDP traffic of GlobalProtect are kept out of Xray.

### Changed

- The firewall rules were completely reworked.
- The logs window was reworked.
- Devices that the router has forgotten stay in the device list of a policy, struck through in red, so they can be turned off.

### Fixed

- DNS packets from certain LAN subnets were dropped.
- IPv4 and IPv6 subnet ranges were not parsed correctly.
- Bypass and redirect rules for single devices (by MAC address) were not applied.

## [0.53.2] - 2025-07-20

### Fixed

- The HTTPUpgrade transport could not be saved.
- The IPsec status check did not cover both native IPsec and Instant Guard.
- IPv6 entries in the logs were not parsed correctly.
- IPv6 routing rules were not set correctly in the firewall.

## [0.53.1] - 2025-07-20

### Added

- A **Subscription URL** for a single outbound. XRAYUI fetches its connection settings on every service restart, and the settings managed by the subscription cannot be edited.
- The hook scripts `firewall_before_start`, `firewall_after_start` and `firewall_after_cleanup` can be edited in **General Options** → **Hooks**.
- A connection check for each outbound. If the connection check was on before the update, it is recommended to turn it off and on again.
- A startup delay in **General Settings**: the number of seconds to wait before Xray starts after a router reboot.
- Loopback traffic, global IPv6 addresses of the LAN and Wi-Fi, and the IPsec VPN subnet are kept out of Xray.

### Removed

- The general connection check and its country flags, replaced by the check for each outbound.
- The manual order buttons in the rules and policies windows.

### Fixed

- Logs were not rotated when they reached the configured size.
- Changing the transport of an inbound or outbound kept the settings of the previous one in the configuration.
- The private and public keys of a WireGuard inbound could not be regenerated.
- IP addresses in the logs were resolved even when dnsmasq was disabled, and device names were not found for IPv6 addresses.
- Profiles were not sorted by name.
- Empty entries such as `settings: {}` were saved to the configuration.

## [0.52.2] - 2025-07-13

### Added

- Simplified Chinese translation, thanks to `@cdzqs`.
- DNS, DHCPv6 and ICMPv6 traffic over IPv6 is kept out of Xray.

### Changed

- **Clients Online** uses the Xray API, which reports active users accurately and uses less CPU and memory.
- The `TPROXY` option is on by default when a configuration is imported.

## [0.52.1] - 2025-06-22

### Added

- Rules for Discord IP addresses and ports when a configuration is imported.

### Changed

- IP addresses in the logs are resolved to domain names faster and more reliably.
- The logs show the nickname of a device, if it has one, instead of its host name.

### Removed

- UDP port `80` from the default port list in the policies manager.

### Fixed

- The log filters for target, inbound and outbound did not work.
- Valid IPv4 and IPv6 subnets were not recognized, which broke connections over PPPoE.
- The firewall rules did not handle dynamic WAN interfaces.

## [0.51.0] - 2025-06-08

### Added

- FakeDNS objects can be created and managed in the **Fake DNS** row of **DNS**. The row is visible when at least one inbound is in `tproxy` mode.
- DNS servers linked to routing rules also use the IP addresses from those rules (Advanced mode).
- Inbounds, outbounds and device policies can be reordered by drag and drop.

### Removed

- The old sort buttons of inbounds and outbounds, replaced by drag and drop.
- The 60-second delay after a router reboot (experimental).

## [0.50.3] - 2025-06-07

### Changed

- The ipset rules are sorted, and duplicates are removed.

### Fixed

- Some wireless interfaces were not handled correctly when the routes were set up.

## [0.50.1] - 2025-06-05

### Fixed

- A simple routing rule without domains made Xray route all traffic through it.

## [0.50.0] - 2025-05-31

### Added

- **Simple** and **Advanced** mode, switched with a button in the top-right corner. Advanced mode, the default, shows every option. Simple mode shows only the most common settings for VLESS and VMess proxies. A configuration that depends on less common settings should stay in Advanced mode, because changing it in Simple mode may cause errors.
- Routing rules can be reordered by drag and drop. ([#125](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/125))

### Changed

- XRAYUI starts from the router's `post-mount` event.

### Fixed

- XRAYUI changed the fonts of other router pages. ([#130](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/130))

## [0.49.4] - 2025-05-07

### Changed

- The firewall cleanup does not restart the `firewall` and `dnsmasq` services.

## [0.49.3] - 2025-05-06

### Added

- The last three configuration files are kept as backups in `/opt/etc/xray/` on every save.

### Fixed

- The page could fail to open when the stored data contained hidden formatting codes.
- The IPv4 address of a secondary WAN was not detected on firmware that stores it under an older name, so it was missing from the firewall exclusions.

## [0.49.2] - 2025-05-04

### Fixed

- The ipset rules for `bypass` and `redirect` were applied during dnsmasq restarts even when Xray was not running.

## [0.49.1] - 2025-05-04

### Changed

- **DNS** → **ipset** has three modes: `off` does nothing, `bypass` lets listed domains skip Xray, and `redirect` sends only matching traffic to Xray.
- Generating the dnsmasq configuration is much faster, which shortens the restart of dnsmasq.

## [0.49.0] - 2025-05-04

### Added

- **Enable DNS bypass (ipset)**. Domains routed to a `FREEDOM` outbound are handled by the router directly, so Xray does not process that traffic.
- Updates to pre-release and draft versions.

### Changed

- The `xhttp` transport was completely reworked. ([#121](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/121))

### Fixed

- Hook scripts in `/jffs/scripts/` did not work when the file was empty before, because the first line (`#!/bin/sh`) was missing.
- Updating to a specific Xray-core version from the command line did not work correctly.
- The dnsmasq configuration was updated in the background instead of in sequence.

## [0.48.5] - 2025-04-29

### Removed

- The firewall rules that kept `STUN` (WebRTC) traffic out of Xray.
- The fixed priority `101` of the policy routing rule.

## [0.48.0] - 2025-04-29

### Added

- Installation checks that the router's JFFS partition is ready and enabled.
- DNS traffic to the router itself (UDP port `53`) and tunnel traffic on UDP ports `500`, `4500` and `51820` are kept out of Xray.

### Changed

- `TPROXY` handles UDP connections and exclusions better.

## [0.47.11] - 2025-04-27

### Added

- **Enable debug logs** in **General Settings**.
- Single backups can be deleted.

### Changed

- The diagnostics output lists kernel modules and is easier to read.
- The WebSocket transport accepts `path` and `host` values of up to 256 characters.

### Fixed

- The packet size (MSS) of connections from Xray was not limited, and IPsec traffic (IKE and NAT-T) had no firewall rules.
- `bypass` policies were ignored in `TPROXY` mode.

## [0.47.2] - 2025-04-27

### Changed

- The firewall handles IPv6 rules better.

## [0.47.1] - 2025-04-27

### Added

- IPv6 support.

### Changed

- The TCP packet size (MSS) of forwarded IPv4 and IPv6 connections follows the path MTU, which avoids fragmentation and improves speed.
- The diagnostics output contains more useful information.

## [0.46.6] - 2025-04-25

### Changed

- A proxy that a routing rule still uses cannot be deleted.
- The firewall rules that exclude local subnets are simpler and faster to match.
- Dialogs fit small screens better.

## [0.46.1] - 2025-04-24

### Added

- The logs can be filtered by source, target, inbound and outbound.
- The `xrayui diagnostics iptables` command shows routing information.

### Changed

- The logs open in a dialog.
- Only traffic from the local network is sent to `dokodemo-door` inbounds in client mode.
- `dokodemo-door` inbounds can have a specific listen address, and server inbounds with a listen address other than `0.0.0.0` accept traffic only on that address.

### Fixed

- Importing a JSON configuration did not work.
- The page was displayed incorrectly with the ROG and TUF designs.

## [0.45.0] - 2025-04-21

### Added

- A password field with a generator for Shadowsocks inbounds.
- **Clients Online Status Check** in **General Settings** shows which clients are connected to Xray. It is off by default.
- `xrayui update xray xx.xx.xx` and `xrayui update xray latest` switch the Xray-core version from the command line.

### Changed

- Xray is downloaded from the official [Xray-core repository](https://github.com/XTLS/Xray-core/releases) instead of being installed with Entware.
- The list of Xray-core versions leaves out pre-releases and drafts.
- Loading progress and service restarts are more reliable.

## [0.44.3] - 2025-04-20

### Added

- **Skip testing XRAY** in **General Options** turns off the configuration test before Xray starts. The test helps to find configuration errors, but skipping it saves resources on low-end routers.
- `ADDON_DEBUG` (0 or 1) in `xrayui.conf` turns on diagnostic output. It is set by editing the file.

### Changed

- The dnsmasq logging settings are added only when they are not there yet, so existing settings are kept.

## [0.44.1] - 2025-04-18

### Changed

- The limit of open files is raised only when an inbound uses `TPROXY`.

### Fixed

- XRAYUI and Diversion could both turn on dnsmasq logging and create duplicate or conflicting settings. It is still recommended to manage dnsmasq logging in only one of them: enabling it in Diversion after XRAYUI creates conflicting settings and can stop the DNS service. The other order is safe.

## [0.44.0] - 2025-04-18

### Added

- An option to clear the logs when Xray restarts.
- A log size limit in the general settings. A log that exceeds it is rotated automatically.
- A nightly update of the geodata files, turned on in the general settings.

### Changed

- The logs are parsed more accurately.

### Removed

- Daily rotation and compression of the logs, to reduce the load on the router.

### Fixed

- The log rotation job was not always created during installation.

## [0.43.3] - 2025-04-17

### Changed

- Turning dnsmasq logging on or off restarts dnsmasq, so the change takes effect immediately.
- The log output was improved.

### Fixed

- Connected clients were not displayed correctly.

## [0.43.1] - 2025-04-16

### Added

- An option in **General Settings** to enable dnsmasq logging. IP addresses in the Xray access log are then replaced with domain names.

### Fixed

- DNS servers entered as a plain address were dropped from the configuration.
- Some actions used the wrong configuration profile.
- The logs were not parsed correctly.

## [0.43.0] - 2025-04-14

### Added

- DNS servers can be linked to routing rules, which simplifies managing domains (Advanced mode).
- **Import JSON** imports the configuration file of another client and adjusts it for the router.
- **Restore from File** in the import window loads a working configuration file without changes.
- A backup created earlier can be restored.

### Fixed

- The DNS tag was missing from the inbounds list in the routing rule form.
- **General Settings** were not saved to the current profile.
- Logging could not be turned on after a default import.

## [0.42.9] - 2025-04-09

### Fixed

- XRAYUI was not always added to the router's menu again after a reboot.
- The default network `tcp` of an inbound was ignored when the firewall rules were applied.

## [0.42.8] - 2025-04-08

### Added

- Several `dokodemo-door` inbounds can be configured. They can be split by method (`REDIRECT` or `TPROXY`) and by network protocol (TCP, UDP or both).

### Fixed

- The page could reload unexpectedly while a configuration was being updated.

## [0.42.7] - 2025-04-06

### Added

- `xrayui update x.xx.x` installs a specific version. Without a version, the latest one is installed.

### Changed

- XRAYUI actions cannot run at the same time, and the time synchronization is more reliable.
- The GitHub proxy is used only for addresses that begin with `github.com`.

### Fixed

- The installation could freeze in the web interface.
- Configuration changes were saved to the default profile (`config.json`) instead of the active one.
- Importing a link that could not be read showed no error message.

## [0.42.5] - 2025-04-03

### Added

- The Xray configuration is backed up with a timestamp before installation.

### Fixed

- Changing the location of the log files sometimes failed.

## [0.42.4] - 2025-04-03

### Fixed

- The **GitHub Proxy** option could not be turned off.
- Updating Xray-core did not use the GitHub proxy.

## [0.42.3] - 2025-04-03

### Added

- **GitHub Proxy** in **General Settings**, for regions where `github.com` is restricted.
- A full backup of the Xray and XRAYUI configuration files, with a download.
- Geodata files are downloaded during installation.

### Changed

- Logs are not stored in `/tmp`. Old log files there can be removed by hand or with a reboot.

### Removed

- **Breaking:** The custom log path. Logs are always stored in `/opt/share/xrayui/logs`.

### Fixed

- A profile could be saved with an empty name.
- Selecting a profile did not work correctly.
- Minor problems during installation.

## [0.41.4] - 2025-03-27

### Changed

- Rotated logs are kept for 2 days instead of 7.

### Fixed

- The firewall script hook for NAT restarts did not work correctly.

## [0.41.3] - 2025-03-23

### Added

- A choice of well-known geodata sources in **General Options**.

### Changed

- Sensitive data is masked better when a configuration is shared.

### Fixed

- Importing a QR code with `REALITY` or `TLS` did not work correctly.
- An update overwrote an existing `logrotate` file.
- The `logrotate` file kept the old paths after the log path in the Xray configuration changed.

## [0.41.0] - 2025-03-22

### Added

- Configuration profiles. The **Configuration** section lists the JSON files in `/opt/etc/xray` and switches between them.
- A custom location for the logs in the general settings.

### Changed

- **Breaking:** Client mode and server mode are merged, and XRAYUI runs as one proxy service. Xray can be a server and a client at the same time: external devices connect to the home network while local devices are routed through an external server. Some configurations may be affected. Routing local devices still needs at least one `dokodemo-door` inbound.
- Log rotation uses the configured paths of the access and error logs.
- Log times are shown in the local time zone.

### Fixed

- The REALITY `shortId` was not generated correctly.
- The list of Xray versions kept old entries when it was loaded again.
- Default settings were not applied correctly to proxies.

## [0.40.0] - 2025-03-11

### Added

- Xray-core can be updated from the official repository. A click on its version in the top-right corner opens the version dialog.
- **Reverse Proxy** section. Its `bridge` and `portal` items can be used in routing right away.

## [0.39.1] - 2025-03-06

### Added

- A packet header obfuscation setting for mKCP.

### Fixed

- Importing an mKCP configuration did not work correctly.
- mKCP numbers were saved as text. To repair values that were changed from the default, it is recommended to reset them to the default, apply, and then set them again.

## [0.39.0] - 2025-03-05

### Added

- VMess, Shadowsocks and Trojan links can be imported, including server address, port, credentials, network and security settings.

### Fixed

- The page could ask for Xray data too early when it was first loaded.

## [0.38.3] - 2025-02-25

### Fixed

- The order of the routing rules was not saved correctly. The settings have to be applied again once after the update.
- The page did not respond without an internet connection.

## [0.38.2] - 2025-02-24

### Added

- The current size of `config.json` is shown, because the file size is limited.
- Time synchronization traffic (NTP, UDP port `123`) is kept out of Xray.

### Removed

- The loading window that appeared when the page opened.

### Fixed

- The logs of Xray-core 25.2 were not parsed correctly.

## [0.38.1] - 2025-02-20

### Fixed

- The window announcing a new version did not work correctly.

## [0.38.0] - 2025-02-20

### Added

- A window announces a new XRAYUI version when the page opens. **Don't want to update** hides it for that version.
- A filter for the device list, next to **Show all devices**.
- The access log shows the name of the source device and the target domain when they are known. The names are not always exact.

## [0.37.1] - 2025-02-19

### Changed

- **Device policies** in the **Routing** section is called **Redirect/Bypass policies**.
- Long device lists in the policy manager can be scrolled.

### Fixed

- The description of the **Devices** field in the policy manager was confusing.

## [0.37.0] - 2025-02-18

### Added

- Bypass and redirect policies for each device, with the same behaviour in `REDIRECT` and `TPROXY` mode. A `bypass` policy sends only the listed ports through Xray, and a `redirect` policy sends everything except the listed ports.

### Changed

- In `TPROXY` mode, the limit of open files is raised to `65535` to handle many connections.

### Removed

- **Breaking:** **Ports redirect/bypass policy**. The new **Device policies** manager replaces it, and settings may have to be adjusted there.

### Fixed

- Editing a routing rule changed its position in the list.
- The connection status check could not be turned off in **General Options**.
- The geosite URL was replaced with the geoip URL. After the update, it is recommended to check the geosite URL and correct it if needed.

## [0.36.0] - 2025-02-12

### Added

- **General Options** window with settings for logs, geodata sources and more.
- Routing rules can be turned on and off with a checkbox in the list.
- The **Configuration** section shows the Xray-core version and how long Xray has been running.

### Changed

- Importing a configuration resets the DNS settings to their defaults (`queryStrategy` `UseIP`, `domainStrategy` `AsIs`).
- The **Logs** section shows only logs. Its settings moved to **General Options**.

### Fixed

- The reconnect button started a second Xray process instead of restarting the running one.
- The general settings window had wrong translations.

## [0.35.3] - 2025-02-10

### Added

- Older Shadowsocks encryption methods (`aes-256-gcm`, `aes-128-gcm`, `chacha20-ietf-poly1305`, `none` and `plain`) next to the recommended 2022 ones.

### Changed

- The generated password is empty for encryption methods that need no key.

## [0.35.2] - 2025-02-09

### Added

- An edit button for proxy users.

### Changed

- The inbound, outbound and routing rule rows have a clearer design, with tags and proxy labels swapped.

## [0.35.1] - 2025-02-08

### Added

- Support for several interface languages.

### Fixed

- The page crashed because of a missing build setting.

## [0.34.3] - 2025-02-06

### Added

- An **Outbound** column in the routing rules list.

### Fixed

- Routing rules created by an import pointed to a default `proxy` tag instead of the imported one. ([#21](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/21))

## [0.34.2] - 2025-02-05

### Added

- A routing rule can be limited to a list of users. It applies when the user's email matches one of them.

### Changed

- Changing the tag of an inbound or outbound updates the routing rules that use it.
- **Check Connection** and **Restart on Reboot** moved to the **General Options** window.

### Fixed

- QR codes in PNG images with a transparent background could not be read.
- The import window warned about replacing the configuration even when the full import was not selected.

## [0.34.0] - 2025-02-05

### Added

- `/jffs/scripts/xrayui version` shows the XRAYUI version.
- `xrayui` can be run from the command line without its full path.
- `/opt/etc/xrayui.conf` sets custom addresses for the `geosite` and `geoip` files.

### Changed

- The connection check runs in the browser and uses `ip-api.com` instead of `freeipapi.com`, because `curl` is limited on some routers.

### Fixed

- The address field did not accept domain names.
- The `allowTransparent` setting of HTTP inbounds caused an error.
- Custom geodata files were not loaded properly, and large ones could not be deleted.

## [0.33.0] - 2025-02-04

### Added

- **Check connection to xray server** in the new **General options** row of the **Configuration** section (client mode). After a restart, XRAYUI asks [freeipapi.com](https://freeipapi.com) through the outbound proxy and shows the result with the flag of the server's country. This takes a few seconds. The option adds an inbound `SOCKS` proxy and a routing rule to the configuration.
- A window that shows the Xray configuration file as formatted JSON, in place of the **show config** button. Sensitive data can be hidden before sharing. It is still recommended to review the configuration before sharing it.

## [0.32.1] - 2025-02-02

### Added

- Services to unblock can be chosen when a client configuration is imported. The matching routing rules are added automatically.
- **Don't break my network devices** in the import window sets the default mode to `bypass`, so that devices such as IoT devices keep working.

### Changed

- The menu entry is added more reliably during installation.

### Fixed

- The name of an advanced DNS server was not displayed correctly.
- The `bypass`/`redirect` mode sometimes did not change when another value was selected.
- The loading indicator did not work correctly.

## [0.31.1] - 2025-01-30

### Added

- Transport and security labels for outbounds.

## [0.31.0] - 2025-01-29

### Added

- **Logs** section for viewing the Xray logs on the page.
- **I'd like to have a complete setup!** in the import window creates all missing inbounds, outbounds and DNS settings from a server link. It overwrites the previous configuration.
- The selected mode is shown in **Ports Bypass/Redirect Policy**.

### Changed

- Import moved from the outbounds to the **Configuration** section, as **Import Config File**.
- The loading indicator is smoother.

### Removed

- The **TCP fragmentation** checkbox of the `FREEDOM` proxy. The fragment packet settings are simpler.

## [0.30.0] - 2025-01-26

### Added

- Log rotation with `logrotate`, so the Xray log files do not grow without limit.

### Fixed

- Installation looked for `netstat` under the wrong package name.

## [0.29.1] - 2025-01-24

### Added

- **Custom GEODATA Files Manager**, opened with **Manage Local Files** in the **Routing** section. Lists of domains and IP addresses are stored under a tag, such as `discord`, compiled on the router and used in routing rules as `ext:xrayui:discord`.

### Changed

- Installation adds missing Entware packages: `sed`, `jq`, `iptables`, `netstat`, `openssl` and `flock`.
- The browser is told not to cache the page, because the router's web server caches it.

### Fixed

- Empty port fields could not be saved in **Ports Bypass/Redirect Policy**.
- The `fixme` command did not work as intended.
- Installation checked for the wrong OpenSSL package.
- Some Merlin script files were not executable. ([#7](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/7))

## [0.28.0] - 2025-01-22

### Added

- **Ports Bypass/Redirect Policy** in the **Routing** section (client mode). In `redirect` mode, the default, all traffic goes to Xray except the listed ports. In `bypass` mode, only the listed ports go to Xray.
- Xray starts 60 seconds after the router boots, so that the firewall rules are in place.

### Fixed

- The IP address of the Xray server was shown in the logs.

## [0.27.1] - 2025-01-22

### Added

- Ports used by Steam, PlayStation, Xbox and the Epic Games Store are kept out of Xray.

### Fixed

- **Clients Online** was not displayed correctly in server mode.

## [0.27.0] - 2025-01-21

### Added

- Outbounds can be imported from a QR code or a link in client mode. Only `VLESS` links are supported so far.
- `/jffs/scripts/xrayui fixme` repairs unexpected XRAYUI problems.
- A yellow exclamation mark shows why Xray failed to start.
- The `spiderX` field for `REALITY` in client mode.

### Changed

- Default Xray values are not saved to the configuration, which keeps the file small. `sockopt` is removed when it is turned off.
- QR code generation has clearer messages and checks.

### Fixed

- The list of connected clients used a fixed server port in server mode. ([#6](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/6))
- Old data could stay in the router's add-on settings. ([#2](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/2), [#7](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/7))
- The selected security type (`REALITY` or `TLS`) was not shown correctly.
- Inbound types were mixed up when the configuration was loaded.
- An empty `sockopt.mark` field was saved as text.

## [0.26.1] - 2025-01-20

### Added

- The geodata update button shows when the files were last updated.
- Forwarded ports are kept out of Xray in `TPROXY` mode. ([#4](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/4))

### Changed

- Custom firewall scripts run before the final XRAYUI rules, in both `TPROXY` and `DIRECT` mode, so that exclusions such as a WAN interface take effect in time.
- Generated SSL certificates are saved as `cert.crt`.
- The button that regenerates the public key of a WireGuard client is shown only after a private key was generated.

## [0.25.0] - 2025-01-19

### Added

- The WireGuard subnet and port are kept out of Xray.

### Changed

- The changelog window has a new design.

### Fixed

- Custom `iptables` scripts did not run when Xray started or stopped.

## [0.24.2] - 2025-01-19

### Added

- QR codes for `VLESS` and `VMESS` connections.
- A default configuration is created when `config.json` is missing.

## [0.23.1] - 2025-01-18

### Added

- `STUN` (WebRTC) traffic is kept out of Xray, so video calls in applications such as Zoom and Microsoft Teams work.

### Changed

- The IP addresses of the Xray server are left out of the logs.

## [0.23.0] - 2025-01-18

### Added

- Hints and detailed help texts for almost all fields.
- A link to the community list of `geosite` domains in the **Routing** section.
- A confirmation before an item is deleted.
- The **Domain Strategy** field in the `sockopt` settings.

### Changed

- Some transport fields are shown only for inbounds or only for outbounds, where they apply.

### Fixed

- The name of a routing rule was displayed incorrectly when it had a custom name.
- The description of the WireGuard inbound was wrong.

## [0.22.2] - 2025-01-17

### Added

- Routing rules can have a custom name.
- An error is logged when the `geosite` files cannot be downloaded.

### Changed

- The routing rules list has clearer names and summaries.

## [0.22.1] - 2025-01-16

### Fixed

- The **Toggle Xray startup on reboot** checkbox sometimes went back to its previous state.

## [0.22.0] - 2025-01-15

### Added

- An option under **Connection Status** that sets whether Xray starts when the router boots.
- The **Mark** and **Outbound network interface** fields in the `sockopt` settings.

### Changed

- The firewall rules for client mode are separate for `DIRECT` and `TPROXY`, and the traffic to the outbound proxy server is excluded in a new way. ([#3](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/3))
- Applying the configuration takes 10 seconds instead of 5, so that Xray has time to restart.

### Removed

- The deprecated shell functions `client add` and `client delete`.

## [0.21.1] - 2025-01-13

### Removed

- Redundant firewall rules that redirected DNS over TCP, because of a persistent problem with Android devices.

## [0.21.0] - 2025-01-13

### Added

- The changelog is shown on the page.
- Traffic to the Xray server and NTP traffic (ports `123` and `323`) are kept out of Xray, which prevents routing loops and keeps the time synchronization working.
- Dropped packets are logged to help with finding problems.

### Changed

- Xray is restarted only when it is running.

### Fixed

- Traffic of devices connected over Wi-Fi was not routed correctly.
- DNS traffic was redirected inconsistently over UDP and TCP (ports `53` and `853`).

## [0.20.1] - 2025-01-12

### Added

- Custom scripts for firewall rules (`iptables`), described in the readme.

### Fixed

- Wireless devices could not connect when Xray was enabled in client mode.

[Unreleased]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.74.0...HEAD
[0.74.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.73.0...v0.74.0
[0.73.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.72.0...v0.73.0
[0.72.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.71.0...v0.72.0
[0.71.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.70.2...v0.71.0
[0.70.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.70.1...v0.70.2
[0.70.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.70.0...v0.70.1
[0.70.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.69.1...v0.70.0
[0.69.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.68.2...v0.69.1
[0.68.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.68.1...v0.68.2
[0.68.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.67.0...v0.68.1
[0.67.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.66.5...v0.67.0
[0.66.5]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.66.4...v0.66.5
[0.66.4]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.66.3...v0.66.4
[0.66.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.66.2...v0.66.3
[0.66.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.66.1...v0.66.2
[0.66.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.66.0...v0.66.1
[0.66.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.65.0...v0.66.0
[0.65.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.64.1...v0.65.0
[0.64.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.63.7...v0.64.1
[0.63.7]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.63.5...v0.63.7
[0.63.5]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.63.4...v0.63.5
[0.63.4]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.62.3...v0.63.4
[0.62.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.62.2...v0.62.3
[0.62.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.62.1...v0.62.2
[0.62.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.61.0...v0.62.1
[0.61.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.60.0...v0.61.0
[0.60.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.59.2...v0.60.0
[0.59.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.59.0...v0.59.2
[0.59.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.58.4...v0.59.0
[0.58.4]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.58.3...v0.58.4
[0.58.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.58.1...v0.58.3
[0.58.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.57.1...v0.58.1
[0.57.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.57.0...v0.57.1
[0.57.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.56.2...v0.57.0
[0.56.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.56.1...v0.56.2
[0.56.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.55.0...v0.56.1
[0.55.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.54.1...v0.55.0
[0.54.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.54.0...v0.54.1
[0.54.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.53.2...v0.54.0
[0.53.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.53.1...v0.53.2
[0.53.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.52.2...v0.53.1
[0.52.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.52.1...v0.52.2
[0.52.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.51.0...v0.52.1
[0.51.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.50.3...v0.51.0
[0.50.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.50.1...v0.50.3
[0.50.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.50.0...v0.50.1
[0.50.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/16bffcca526f0888e000b37a44c7c38d2525ed85...v0.50.0
[0.49.4]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.49.3...16bffcca526f0888e000b37a44c7c38d2525ed85
[0.49.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.49.2...v0.49.3
[0.49.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.49.1...v0.49.2
[0.49.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.49.0...v0.49.1
[0.49.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.48.5...v0.49.0
[0.48.5]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.48.0...v0.48.5
[0.48.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.47.11...v0.48.0
[0.47.11]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.47.2...v0.47.11
[0.47.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.47.1...v0.47.2
[0.47.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.46.6...v0.47.1
[0.46.6]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.46.1...v0.46.6
[0.46.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.45.0...v0.46.1
[0.45.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.44.3...v0.45.0
[0.44.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.44.1...v0.44.3
[0.44.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.44.0...v0.44.1
[0.44.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.43.3...v0.44.0
[0.43.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.43.1...v0.43.3
[0.43.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.43.0...v0.43.1
[0.43.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.42.9...v0.43.0
[0.42.9]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.42.8...v0.42.9
[0.42.8]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.42.7...v0.42.8
[0.42.7]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.42.5...v0.42.7
[0.42.5]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.42.4...v0.42.5
[0.42.4]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.42.3...v0.42.4
[0.42.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.41.4...v0.42.3
[0.41.4]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.41.3...v0.41.4
[0.41.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.41.0...v0.41.3
[0.41.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.40.0...v0.41.0
[0.40.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.39.1...v0.40.0
[0.39.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.39.0...v0.39.1
[0.39.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.38.3...v0.39.0
[0.38.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.38.2...v0.38.3
[0.38.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.38.1...v0.38.2
[0.38.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.38.0...v0.38.1
[0.38.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.37.1...v0.38.0
[0.37.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.37.0...v0.37.1
[0.37.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.36.0...v0.37.0
[0.36.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.35.3...v0.36.0
[0.35.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.35.2...v0.35.3
[0.35.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.35.1...v0.35.2
[0.35.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.34.3...v0.35.1
[0.34.3]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.34.2...v0.34.3
[0.34.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.34.0...v0.34.2
[0.34.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.33.0...v0.34.0
[0.33.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.32.1...v0.33.0
[0.32.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.31.1...v0.32.1
[0.31.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.31.0...v0.31.1
[0.31.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.30.0...v0.31.0
[0.30.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.29.1...v0.30.0
[0.29.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.28.0...v0.29.1
[0.28.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.27.1...v0.28.0
[0.27.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.27.0...v0.27.1
[0.27.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.26.1...v0.27.0
[0.26.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.25.0...v0.26.1
[0.25.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.24.2...v0.25.0
[0.24.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.23.1...v0.24.2
[0.23.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.23.0...v0.23.1
[0.23.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.22.2...v0.23.0
[0.22.2]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.22.1...v0.22.2
[0.22.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.22.0...v0.22.1
[0.22.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.21.1...v0.22.0
[0.21.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.21.0...v0.21.1
[0.21.0]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/v0.20.1...v0.21.0
[0.20.1]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/releases/tag/v0.20.1
