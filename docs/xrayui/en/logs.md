# Logs

The **Logs** window of XRAYUI has three logs:

- The **access log** has one entry per connection: the device that opened it, the destination and the outbound that carried it.
- The **error log** has the messages of Xray itself: failed connections, configuration problems and, at the detailed levels, every step of a connection.
- The **SNI log** has the domain names that devices connect to, including the connections that bypass Xray. It is recorded only while its capture is running and is described in [SNI Log](b4sni).

Xray writes the access log and the error log. Both are turned on and off in **General options**.

[[toc]]

## Log settings

1. Open **General options** in the **Configuration** section.
2. Go to the **Logs** tab.
3. Turn the logs on or off and set the options below.
4. Click **save**.

![log settings](../.vuepress/public/images/general-options/20250816173339.png)

| Option                                | Effect                                                                                                                                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Enable dnsmasq logs**               | Shows domain names in the access log instead of IP addresses.                                                                                                                         |
| **Enable access logs**                | Records connections.                                                                                                                                                                  |
| **Enable error logs**                 | Records the messages of Xray.                                                                                                                                                         |
| **Log level**                         | Sets how detailed the error log is. Shown while the error log is enabled.                                                                                                             |
| **Enable DNS logs**                   | Adds the queries answered by the built-in DNS server of Xray to the access log. The access log has to be enabled as well.                                                             |
| **Max log size**                      | The file size in megabytes that starts rotation, 10 by default.                                                                                                                       |
| **Clear logs on xray restart**        | Deletes the access and error logs every time Xray restarts.                                                                                                                           |
| **Integrate XRAYUI logs with Scribe** | Shows the messages of XRAYUI itself in the web interface of [Scribe](https://github.com/AMTM-OSR/scribe), when Scribe is installed on the router. The two Xray logs are not included. |

### Log level

| Level     | Error log contains                            | Suitable for                         |
| --------- | --------------------------------------------- | ------------------------------------ |
| `none`    | Nothing. The access log is turned off as well | Routers where logs are not needed    |
| `error`   | Errors only                                   | A stable configuration               |
| `warning` | Errors and warnings                           | Everyday use, the recommended choice |
| `info`    | The main steps of every connection            | Finding out why a connection fails   |
| `debug`   | Everything, including internal messages       | Short tests only                     |

### Domain names in the access log

Xray usually records the destination of a connection as an IP address. With **Enable dnsmasq logs** on, XRAYUI looks the address up in the DNS answers given to the devices and shows the domain.

Many sites share one address, above all behind a CDN such as Cloudflare or Akamai. In that case the log shows the domain that resolved to the address last, which can differ from the site that was opened. The [SNI log](b4sni) reads the domain from the connection itself.

## Viewing logs

The **Logs** section is at the bottom of the main page in **advanced** mode. The **view logs** button opens the window, with a tab for each log. The tab of a log that is turned off says where to enable it.

The window loads the last 200 entries of the access log or the error log, shows the newest first and keeps refreshing. **pause** stops the refresh while an entry is being read, **resume** starts it again. Times are in the time zone of the browser.

### Access log

![access log](../.vuepress/public/images/logs/20261217010001.png)

| Column       | Contents                                                                                            |
| ------------ | --------------------------------------------------------------------------------------------------- |
| **Source**   | Device name and address. For a client of an inbound such as VLESS, the client's email is shown too. |
| **Target**   | Protocol (TCP or UDP), domain or address, and port.                                                 |
| **Inbound**  | Tag of the inbound that accepted the connection.                                                    |
| **Outbound** | Tag of the outbound that carried the connection, and how it was chosen.                             |

The colour of the outbound shows where the traffic went:

- green: directly to the internet (Freedom)
- red: blocked (Blackhole)
- purple: through a proxy

The word next to it shows how the outbound was chosen:

- **rule**: a [routing rule](routing) matched the connection.
- **default**: no rule matched, and Xray used the first outbound in the list.

Entries marked **DNS** are the queries recorded by **Enable DNS logs**: the domain, the addresses in the answer and the response time, or **from cache**. Other entries, such as a rejected connection, are shown as plain text.

### Error log

![error log](../.vuepress/public/images/logs/20261217010002.png)

| Column         | Contents                                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Level**      | Severity of the entry. Errors are highlighted in red, warnings in yellow.                                                         |
| **Connection** | Number that Xray gave to the connection. All entries with the same number have the same colour and belong to the same connection. |
| **Component**  | Part of Xray that wrote the message.                                                                                              |
| **Message**    | Text of the message. The causes of an error are listed below it, one per line.                                                    |

At the `info` and `debug` levels the device name is shown next to the number of a connection that came from a device in the local network.

Repeated entries are folded into one row at the time of the latest, with a counter such as **×6**. Requests that XRAYUI itself makes to the statistics of Xray are hidden.

### Search and filters

The search field covers the whole entry: device, address, domain, port and text. Several words narrow the result, so `tv 443` finds entries that contain both.

The access log can also be narrowed by source, inbound and outbound. The buttons above the error log leave only entries of the chosen level and the more severe ones, and show how many there are. **clear filters** shows all loaded entries again.

### Finding why a connection fails

1. Set **Log level** to `info` in **General options**.
2. Open the site or the app on the device.
3. Open the **Error log** tab and click **pause** as soon as the error appears. On a busy network 200 entries cover only a few seconds.
4. Click **Error**, then the number of the connection. The window then shows all loaded entries of that connection.
5. Set **Log level** back to `warning` after the check.

### Raw data

**raw data** opens the loaded entries as plain text in a new tab, with nothing folded or hidden. Times there are in UTC.

::: warning Private data
Logs contain the addresses of devices and servers and the sites that were visited. **raw data** does not mask them, so they have to be removed before a log is published, for example in a GitHub issue.
:::

## File size and location

XRAYUI checks the size of the logs every 15 minutes. A log larger than **Max log size** is moved to an archive copy and a new one is started. Up to two copies of each log are kept.

| File       | Path                                     |
| ---------- | ---------------------------------------- |
| Access log | `/opt/share/xrayui/logs/xray_access.log` |
| Error log  | `/opt/share/xrayui/logs/xray_error.log`  |

::: danger Flash memory wear
USB flash drives wear out from constant writing, and on a busy network the access log can get hundreds of entries per minute. Logs that are not needed are best kept off, and the `info` and `debug` levels are meant for the time of a check.
:::
