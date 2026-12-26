# DNS leaks and how to avoid them

A DNS leak occurs when DNS (Domain Name System) requests go outside your encrypted tunnel. This allows your ISP or other parties on the path to see the domains you look up, even if your traffic itself is proxied or VPN-encrypted.

In this guide, “no DNS leak” means your DNS queries do not leave directly via your ISP link. They should traverse your tunnel (e.g., to your VPS) or another path you control.

## Am I leaking?

Use any of these test services:

- [dnsleaktest.com](https://dnsleaktest.com/)
- [browserleaks.com](https://browserleaks.com/dns)
- [controld.com](https://controld.com/tools/dns-leak-test)
- [nordvpn.com](https://nordvpn.com/dns-leak-test/)
- [surfshark.com](https://surfshark.com/dns-leak-test)
- [atrill.com](https://www.astrill.com/dns-leak-test)

::: tip How to read the results

- Ignore the final “protected/not protected” labels. Many services flag “not protected” if you aren’t using their resolver.
- Focus on the list of DNS server IPs and their locations.
- If the listed DNS servers are in your VPS location (or the resolver you chose) and you do not see your ISP’s DNS routed through your home country, you are not leaking to the ISP.
  :::

## Why a leak happens

The leak is **not** about your proxied connections. When you open a site through Xray, the hostname is handed to your VPS and resolved there, so the connection itself doesn’t leak. The leak is a **separate** DNS query: your browser or operating system asks the router (dnsmasq) to resolve a name, and dnsmasq forwards that question to whatever upstream it was given — often your ISP. That upstream query is what leak-test sites measure.

To close it, XRAYUI turns Xray into the **resolver** for the router: it intercepts those queries, answers them with Xray's built-in DNS server, and sends the actual lookups out through your tunnel — optionally using DNS-over-HTTPS (DoH) for specific domains.

```mermaid
flowchart TD
    App["📱 Application<br/>(browser, game...)"] -->|"DNS query<br/>example.com"| Dnsmasq["🛜 dnsmasq<br/>on the router"]
    Dnsmasq -->|"forwarded to<br/>Xray DNS inbound"| DnsIn["🚪 sys:dns-in<br/>dokodemo :53"]
    Bypass["📟 LAN client hardcoding<br/>8.8.8.8 (bypasses dnsmasq)"] -.->|"hijack rule<br/>port 53"| Resolver

    DnsIn --> Resolver["🧠 sys:dns-out<br/>Xray built-in resolver"]
    Resolver --> Pick{"Domain matches a<br/>DNS server rule?"}
    Pick -->|"e.g. browserleaks.com"| Doh["🔐 DoH resolver<br/>(your choice)"]
    Pick -->|"everything else"| Fallback["🌍 8.8.8.8<br/>fallback"]
    Doh --> Upstream["Lookup (dnsQuery)<br/>first proxy outbound, unless<br/>a rule for dnsQuery applies"]
    Fallback --> Upstream
    Upstream -->|"encrypted tunnel"| VPS["☁️ VPS"]
    VPS -->|"answer through tunnel"| App

    style App fill:#4a9eff,color:#fff,stroke:none
    style Dnsmasq fill:#4a9eff,color:#fff,stroke:none
    style Bypass fill:#607d8b,color:#fff,stroke:none
    style DnsIn fill:#9c27b0,color:#fff,stroke:none
    style Resolver fill:#9c27b0,color:#fff,stroke:none
    style Pick fill:#ff9800,color:#fff,stroke:none
    style Doh fill:#4caf50,color:#fff,stroke:none
    style Fallback fill:#4caf50,color:#fff,stroke:none
    style Upstream fill:#9c27b0,color:#fff,stroke:none
    style VPS fill:#4caf50,color:#fff,stroke:none
```

## How to configure XRAYUI

> [!important]
> This manual applies to **XRAYUI v0.68.0** and above. The version is shown by `xrayui version`. On older versions DNS leak protection was a manual, multi-step setup. After an update from such a version it is enough to turn on the switch below.
>
> [Another outbound for some lookups](#send-some-lookups-through-another-outbound) and [**DNS only through Xray**](#dns-inbound-created-by-hand) need a version newer than v0.72.0.

It is now a single switch. You no longer create a DNS inbound, a DNS outbound, transport settings, or routing rules by hand — XRAYUI provisions and maintains all of that automatically.

### Enable DNS leak protection

Open the **DNS** section (advanced mode) and turn on **DNS leak protection**.

The lookups of the resolver leave through the **first proxy outbound**, the first non-system proxy in the Outbounds list. A routing rule can send some or all of them [through another outbound](#send-some-lookups-through-another-outbound).

That’s it. On apply, XRAYUI creates and keeps in sync:

- a dedicated DNS inbound (`sys:dns-in`) that dnsmasq forwards the router’s queries to;
- a DNS outbound (`sys:dns-out`) — Xray’s built-in resolver;
- routing rules that hand intercepted queries to the resolver and send its **own** lookups through the first proxy outbound;
- a hijack rule that catches LAN clients which bypass dnsmasq with a hardcoded resolver (e.g. `8.8.8.8`) and answers them from the tunnel instead of letting them leak. This needs `tcp,udp` in the **Network** field of the TPROXY inbound that takes the LAN traffic. With `tcp` alone, the queries of these clients are blocked.

### Choose your resolvers (DoH and per-domain targets)

In the same DNS section, open **Servers**. This is where you decide *how* names are resolved:

- Add a **DoH resolver** by entering its URL as the server address, e.g. `https://xbox-dns.ru/dns-query` or `https://cloudflare-dns.com/dns-query`.
- Give a server **domain rules** to use it only for specific names — for example route `browserleaks.com`, `browserleaks.org`, `browserleaks.net` to a DoH resolver of your choice.
- Leave a plain resolver such as `8.8.8.8` **at the bottom of the list** as a catch-all fallback. Its lookups still ride the tunnel, so it does not leak.

A name that matches domain rules goes to the server with these rules. Every other name goes to the first server in the list without **Skip fallback**, even if that server has domain rules for other names. **Skip fallback** is therefore turned on for every server with domain rules. The **advanced** button opens the form with **Domains** and **Skip fallback** for a new server, and **edit** opens it for a saved one. The **add** button creates a server without domain rules.

| Server | Domains | Skip fallback |
| --- | --- | --- |
| `https://xbox-dns.ru/dns-query` | `browserleaks.com`, `browserleaks.org`, `browserleaks.net` | on |
| `8.8.8.8` | none, answers everything else | off |

![20260706212130](../.vuepress/public/images/dns-leak/20260706212130.png)
![20261226170000](../.vuepress/public/images/dns-leak/20261226170000.png)
![20260706212158](../.vuepress/public/images/dns-leak/20260706212158.png)

XRAYUI does not add servers to the list. A warning is shown while the names without a match have no server of their own.

### Send some lookups through another outbound

Some names resolve only from the country or the network of the provider, for example the Wi-Fi calling gateway of a mobile operator. Their lookups have to leave past the tunnel, while all others stay in it. This takes a server for these names and a routing rule for that server:

1. In **Servers**, press **advanced** and enter the address of the resolver, for example `77.88.8.8`. Enter the names in **Domains**, turn on **Skip fallback** and save.
2. In **Routing**, add a rule with these settings:

   | Setting | Value |
   | --- | --- |
   | **Outbound connection** | the direct outbound |
   | **Inbound connections** | `dnsQuery` |
   | **Target IP List** | `77.88.8.8` |

3. Apply.

`dnsQuery` is the default **Tag** in the DNS section, and it stands for the lookups of Xray itself. Only rules with this tag decide where the lookups go. Other rules, such as one that sends all traffic directly, do not affect them.

The rule matches the address of the resolver, not the name being looked up. For a DoH resolver such as `https://dns.yandex.ru/dns-query`, its host name `dns.yandex.ru` goes into **Domains** of the rule instead of an IP address. A rule with neither sends all lookups to its outbound.

::: warning
The provider sees the lookups that leave directly. The server for them should list only the names that need it.
:::

### DNS inbound created by hand

The entries of **DNS leak protection** cannot be edited. A setup that needs another port or its own rules for DNS queries is created by hand:

1. Leave **DNS leak protection** off.
2. Add a DOKODEMO inbound:

   | Setting | Value |
   | --- | --- |
   | **The listening address** | `127.0.0.1` |
   | **Listening Port** | any free port, for example `55100` |
   | **Follow redirect** | off |
   | **Destination address** | any IP address, for example `1.1.1.1`; Xray answers the queries itself |
   | **Destination port** | `53` |
   | **Network** | `tcp,udp` |

3. Add a DNS outbound.
4. In **Servers** of the DNS section, add at least one server, for example `8.8.8.8`. With an empty list Xray asks the resolver of the router.
5. Add a routing rule from the new inbound to the DNS outbound. For devices with a hardcoded resolver, add a second rule: the inbound that takes the LAN traffic, target port `53`, to the DNS outbound. When that inbound uses TPROXY, its **Network** has to be `tcp,udp`. With `tcp` alone, the DNS queries of these devices are blocked.
6. Add a routing rule with `dnsQuery` in **Inbound connections** and the outbound for the lookups of Xray.
7. Move these rules above all broader ones, such as a rule that sends all traffic directly. In this setup the first matching rule in the list decides.
8. Apply.
9. In **General Settings → DNS**, turn on **DNS only through Xray** and save. Saving this window reloads the page, and changes that are not applied yet are lost.

The router then sends its DNS queries only to this inbound, and queries to port 53 that go past Xray are blocked. **Domains** and **Skip fallback** of the servers work as described above.

### Optional hardening

Go to **General Settings → DNS**:

- **Block QUIC** — see below. Recommended.

With DNS leak protection on, XRAYUI also locks the router down so stray DNS cannot escape: dnsmasq is told to forward **only** to Xray (`no-resolv`, the WAN-provided resolvers are commented out), and a firewall chain drops any UDP/TCP packet to port 53 that isn’t going to the Xray DNS path. This catches router-local processes and LAN clients that try to reach an upstream resolver directly.

### Troubleshooting

- **Name resolution stops working after enabling the switch** — make sure a real proxy outbound exists (if there is none, add a VLESS/VMess/Trojan outbound first): DNS rides your first proxy outbound. Check that the proxy itself is up; with a catch-all DoH/fallback, all DNS depends on the tunnel being reachable.
- **A specific device still leaks** — the firewall lock and the hijack rule cover plain UDP/TCP 53. A device using its own DoH (HTTPS, port 443) or DoT (TCP 853) bypasses them. **Block QUIC** closes the UDP/443 path; for TCP/443 DoH you currently need to block the resolver’s IPs at the firewall or via routing rules.
- **The test shows two resolver sets: your chosen DoH plus datacenter resolvers in your VPS region** (e.g. “Microsoft Corporation” for an Azure VPS, “Amazon” for AWS) — the second set comes from your **exit server**, not from your network. If the server-side Xray inbound has sniffing with `destOverride` (Marzban, x-ui and similar panel templates enable it by default), the server re-resolves every sniffed hostname with its own system DNS — usually the cloud provider’s resolver — so leak tests see both it and your DoH. It also silently overrides the answers of the resolver you picked. Fix it on the VPS: add `"routeOnly": true` next to `destOverride` in the inbound’s `sniffing` block and restart Xray/the panel. The server will then connect to the IPs your router already resolved.
- **Router itself can’t resolve names** — dnsmasq must forward to the Xray DNS inbound. Check `/etc/dnsmasq.conf` for the `server=127.0.0.1#…` line XRAYUI generates; if it’s missing, the inbound wasn’t discovered — disable and re-enable the switch, then re-apply.

### Block QUIC

QUIC is a protocol that uses UDP port 443. In some cases, QUIC traffic may bypass the transparent proxy, which can cause your real IP address to leak — especially over IPv6.

Go to **General Settings → DNS** and enable **Block QUIC**. This rejects all QUIC (UDP 443) traffic at the firewall level, forcing your browser and apps to fall back to regular TCP HTTPS, which is properly proxied through Xray.

> [!note]
> Blocking QUIC does not break websites. All modern browsers seamlessly fall back to HTTPS over TCP when QUIC is unavailable. You may notice a small initial delay on the first connection to some sites.

## Testing

1. In **Servers**, press **advanced**, enter the address of a DoH resolver, turn on **Skip fallback** and enter the test domains in **Domains**:

   ```text
   browserleaks.com
   browserleaks.org
   browserleaks.net
   ```

2. Apply, then open [browserleaks.com/dns](https://browserleaks.com/dns) and verify that the reported DNS servers come from your VPS / the DoH resolver you chose — not your ISP.
