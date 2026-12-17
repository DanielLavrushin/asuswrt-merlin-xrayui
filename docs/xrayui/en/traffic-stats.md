# Traffic Statistics

XRAYUI counts the traffic that passes through Xray and keeps the history for 90 days. The statistics show how much was downloaded and uploaded through each outbound, through each inbound and by each client.

[[toc]]

## Turning the statistics on

1. Open **General Options** in the **Configuration** section.
2. On the **General** tab, select **Traffic statistics**.
3. Click **Save**.

Xray restarts and counting begins. The **Traffic Statistics** panel appears on the main page, and **Display** opens the window.

## Reading the window

The buttons on the left choose what the table lists.

| Button        | What it lists                                                              |
| ------------- | -------------------------------------------------------------------------- |
| **Outbounds** | Where the traffic leaves the router: a proxy server or a direct connection |
| **Inbounds**  | Where the traffic enters Xray, for example the transparent proxy or SOCKS  |
| **Clients**   | Clients that connect to Xray on the router, by their email                 |

The buttons on the right choose the period. **Today** and **24 hours** have one bar per hour, the longer periods one bar per day, in the router's time zone.

Pointing at a bar shows the traffic of that hour or day. Clicking a name in the table narrows the chart to it, and a second click shows everything again.

## What is counted

- Only traffic that passes through Xray. Devices and addresses excluded by the [Bypass/Redirect policy](br-policy.md) are missing.
- Outbounds, inbounds and clients with a name. Xray has no counters for single LAN devices or websites.
- Long connections through a direct outbound or with XTLS Vision are added when they close. A large download can therefore appear in one bar at its end. A connection that is still open when Xray restarts is not added.
- Xray has no counter for downloads over UDP, such as QUIC video, on an inbound in TPROXY mode. The **Outbounds** list includes them.
- With older Xray-core versions the **Inbounds** list is incomplete. Before 26.10.21 it misses UDP traffic of SOCKS inbounds. Before 26.9.30 it stays empty while the configuration has a TUN inbound, and before 26.4.13 also with a Hysteria inbound.
- Traffic that goes through a chain of outbounds counts for each of them. The sum of the **Outbounds** list is then higher than the real traffic.
- The requests of [Check connection to xray server](general-options.md#check-connection-to-xray-server) count for the outbounds they go through.

## History

The history survives a restart of Xray and of the router. After a router reboot, a power failure or a crash of Xray, up to the last 10 minutes can be missing.

Turning the option off stops the counting and keeps the history. A renamed outbound, inbound or client starts a new row, and the old row stays until its days are older than 90. The history is not part of a backup.
