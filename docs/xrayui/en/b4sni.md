# SNI Log

The SNI log shows the domain names that devices connect to. A device sends the domain name in clear text at the start of almost every encrypted connection, in a field called SNI (Server Name Indication).

The [access log](logs) lists only the connections that go through Xray. The SNI log covers all traffic that passes the router, including the traffic that bypasses Xray. It helps to find out which domains an app or a device uses and to add them to a [routing rule](routing).

[[toc]]

## Starting the capture

The log is recorded only while the capture is running.

1. Click **view logs** in the **Logs** section at the bottom of the main page. The section is shown in **advanced** mode.
2. Go to the **SNI** tab.
3. Click **start**.

![SNI log by device](../.vuepress/public/images/b4sni/20261217010001.png)

The capture continues after the window is closed, and the **Logs** section then shows **SNI capture is running**. It ends with the **stop** button or a restart of the router. The recorded entries stay in the log until they are cleared.

## Views

| View            | Contents                                                                              |
| --------------- | ------------------------------------------------------------------------------------- |
| **By Device**   | Devices, the most active first. A click on a device name shows the domains it opened. |
| **By Domain**   | Domains, the most requested first, with the devices that opened them.                 |
| **Live Stream** | Single connections, the newest first, with the address and the port of the server.    |

![SNI log by domain](../.vuepress/public/images/b4sni/20261217010002.png)

**Hits** is the number of connections. Times are in the time zone of the browser.

A device without a known name is shown by its address. Entries under the router's own internet address are the connections of the router itself, for example those of Xray to a proxy server. A device's connection that leaves the router directly, without a proxy, can be listed there a second time.

The search field works in all views and covers the device, address, domain and port. The line below it sums up the entries found: TCP and UDP connections, the number of different domains, the most requested domain and the most active device.

## Adding domains to a routing rule

1. Click **+ Rule** next to a domain. For several domains, select their checkboxes and click **add selected to rule**. The checkbox of a device selects all its domains.
2. Choose an existing rule, or **New rule** with a name and an outbound.
3. Click **add**.
4. Close the window and click **Apply** on the main page.

The rule then covers the domain and all its subdomains. A new rule goes to the end of the list, and [rules are checked from top to bottom](routing), so it has to be moved up when an earlier rule matches the same traffic.

## Exporting and clearing

- **export CSV** saves the entries found in the current view as a table.
- **raw data** opens the whole log as plain text in a new tab. Times there are in UTC.
- **clear logs** deletes the recorded entries. A running capture continues.

The log holds about the last 1000 connections.

::: warning Private data
The log contains device addresses and the sites that were visited. They have to be removed before a file is published, for example in a GitHub issue.
:::

## What the log does not show

- **Pages and their content.** Only the domain name is sent in clear text.
- **Connections opened before the capture started.** The name is sent once, at the start. Reopening the app or the page creates a new connection.
- **Connections without a domain name**, such as plain HTTP or apps that connect straight to an IP address.
- **Names hidden by ECH** (Encrypted Client Hello). The log then shows a common name of the provider, such as `cloudflare-ech.com`, instead of the site.
- **Traffic inside a VPN app on the device.** At most the connection to the VPN server is visible.
