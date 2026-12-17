---
name: xrayui-fake-router
description: Create and reserve a fake ASUS router (a Docker container with the real Xray core, the ASUS web pages, LAN clients and the XRAYUI build of the current worktree) and test XRAYUI in it, without touching a real router or other sessions. Use for any XRAYUI check in a browser or a running backend - UI changes, Apply, payload chunking, service_event handlers, firewall and DNS rules, client traffic through Xray, profiles, reboot, screenshots - and whenever a worktree change needs testing or several sessions work at once. Also use when the lab lacks a firmware feature and has to be extended. Says which checks still need a real router.
---

# Fake router

Each worktree gets its own router, so sessions do not wait for one device or overwrite each
other's state. The fake router is for UI and everyday testing, a real one for the checks in the
last table.

## Reserve one

The first start on a machine needs Docker on amd64 Linux and ssh access to a router with
Asuswrt-Merlin. It builds the image, downloads Xray and copies the firmware's web files, read-only,
into `~/.cache/xrayui-fake-router`:
`FAKE_ROUTER_FIRMWARE_HOST=<user>@<router> tools/fake-router/fake-router.sh up`. They are ASUS's
files: never commit or publish them. After that no router is needed; `fake-router.sh firmware`, with
the same variable and every fake router stopped, copies them again after a firmware update.

From the root of the worktree:

```sh
pnpm run build                        # when a watcher owns dist/, leave the build to it
tools/fake-router/fake-router.sh up   # prints the page URL, about 5 s
```

| Command | What |
| --- | --- |
| `up` | Starts the router, or prints the URL of the one already running. One that was stopped, by a PC restart for example, starts again with its `/jffs` and `/opt`. Creating a router also deletes the lab images no router uses. |
| `list` | All fake routers, stopped ones too: name, state, port, owner. |
| `url` | The page URL. The port changes with every `down`, `up` and `reboot`. |
| `sh '<command>'` | Runs a command on the router. A script goes in with `sh sh -s < script.sh`. |
| `client laptop '<command>'` | Runs a command on a LAN device (`laptop` 192.168.50.10, `phone` 192.168.50.11). It is created on first use and gets its DNS and route from the router. |
| `reboot` | Restarts the router: `/jffs`, `/opt` and committed nvram survive; `/tmp`, `/var`, cron jobs, rules and clients do not. |
| `log` | Syslog and the web server's output. |
| `down` | Deletes the router with all its state. The image stays for the next `up`. |

The name comes from the worktree directory, and that is the reservation: `up`, `sh` and `down`
refuse a router that another checkout holds. Never remove another session's container with
`docker rm`. For a second router in one worktree, put `FAKE_ROUTER=<name>` before every command.

The check is per checkout, not per session: in a shared checkout `up` hands out the router another
session already uses. Run `list` first there and take an own `FAKE_ROUTER=<name>`.

Run `down` when the testing is over, and before the worktree is removed.

## Test

- **After a change**: `pnpm run build`, then reload the page. `dist/` is mounted, so the running
  router has the new build at once. Use `down` and `up` after a change to the boot sequence or to
  the hook lines in `install.sh`, which are read at start.
- **Browser**: any browser tool that reaches localhost, in a tab of its own. There is no login.
  `sh 'touch /tmp/signed-out'` makes the web server answer like an expired login session.
- **Seed a config**: `fake-router.sh sh 'cat >/opt/etc/xray/config.json' < config.json`, then
  `fake-router.sh sh 'xrayui restart'`. DNS comes back about 4 s after the restart. The response
  file keeps `loading: "Restarting dnsmasq..."` until the page is loaded; that is not a hang. Never
  copy in a real router's config: it holds live credentials, and this Xray would dial real servers.
- **Traffic**: `fake-router.sh client laptop 'curl -s -o /dev/null -w "%{http_code}\n" https://example.com'`.
  It enters through `br0` and the TPROXY or REDIRECT rules, so the access log shows the client and
  the outbound it got.
- **A proxy server**: a second router (`FAKE_ROUTER=<name>`) with a VLESS or other inbound. The
  first one reaches it by its container name, `fake-router-<name>`. From the WAN side only the web
  page and the ports that XRAYUI opens answer, as `INPUT` ends in `DROP` on a router.
- **Firewall rebuild**: `sh 'service restart_firewall'` flushes the rules and runs the hooks, as
  the firmware does after a WAN or settings change. The XRAYUI rules have to come back.
- **IPv6** is off, as it is by default on the routers. `FAKE_ROUTER_IPV6=1 fake-router.sh up`
  creates a router with it; one that exists without it needs `down` first.

| On the router | What |
| --- | --- |
| `/opt/etc/xray/config.json`, `/opt/etc/xrayui.conf` | The Xray config, the XRAYUI settings |
| `/www/user/xrayui/xray-ui-response.json` | The response file the page polls |
| `/jffs/addons/custom_settings.txt` | The add-on settings, with `xray_payloadN` while an Apply runs |
| `/opt/share/xrayui/logs/` | Xray logs, unless the config names others |
| `/etc/dnsmasq.conf`, `iptables -t mangle -S XRAYUI`, `iptables -t nat -S XRAYUI`, `ip rule` | What the backend generated |
| `/tmp/syslog.log`, `/tmp/lab-gaps` | Syslog, the gap list (below) |

| Line in `log` | Meaning |
| --- | --- |
| `nvram_check fail: ... over length` | A submitted value is over 8192 bytes. The real firmware drops it too. |
| `HAZARD: ...` | Served data contains `<%` or `<#` that can truncate the file or hang the real httpd. Treat it as a bug. |
| `lab-gap: no stand-in for ...` | XRAYUI asked for a firmware feature the lab does not have. Extend the lab. |

## Extend the lab

When XRAYUI needs a firmware feature the lab lacks, add it and send it in the same pull request as
the change that needs it, so the next session has it too. Do not work around the gap in the test.

Read the gaps with `fake-router.sh sh 'cat /tmp/lab-gaps'`. A missing command does not appear
there: it fails with `not found`, as on a router that lacks it.

| Missing | Goes into (`tools/fake-router/`) |
| --- | --- |
| nvram key | `rootfs/etc/nvram.txt`; a value known only at start, `nvram set` in `rootfs/opt/fake/init.sh` |
| ASP function or `appGet.cgi` hook | `FUNCTIONS` in `httpd.js` |
| Other `.cgi` page | `handle` in `httpd.js` |
| Service action or firmware event | `handle_event` in `rootfs/opt/fake/init.sh`; the hook scripts it runs on a router have to run here too |
| Command | BusyBox applet: its name in `applets`. Other: its name in `commands`, plus the package in `Dockerfile` or a script in `rootfs/` |
| LAN device | `CLIENTS` in `httpd.js`, `client` in `fake-router.sh` |

Rules:

1. **Copy what a router does, with evidence**: output captured on a device (read-only) or the
   asuswrt-merlin source. Name the source in the commit message. Never invent an answer that makes
   the test pass; without evidence, say that the lab cannot answer the question.
2. **A refusal counts as much as a feature.** A command, option or iptables match the router lacks
   has to fail here as well. That is why `/bin/sh` has no `command` builtin, `tr` no character
   classes, `find` no `-type` or `-maxdepth`, `flock` no `-w` and iptables no `owner` match, and
   why `base64` and `timeout` are missing: on a router they come from optional Entware packages.
   `busybox <applet> --help` on a device shows what its build supports.
3. **No data from a real device**: MAC addresses, host names, public addresses, keys and the
   firmware's own files stay out of the repository.
4. Add a case to `tests/backend/fake-router.spec.ts` when `httpd.js` changes. The same spec fails
   when the page uses an ASP function, or the page or the backend an nvram key, that the lab does
   not know.
5. `down` and `up` rebuild the image. Other worktrees keep running their own, so an unfinished
   extension cannot disturb them.

## What still needs a real router

| Check | Why the fake router cannot answer it |
| --- | --- |
| A firewall change before it is called done | iptables here is a newer, nft-backed version on the PC's kernel. Only the refusals known so far are imitated. |
| TUN and WireGuard kernel interfaces | Same reason: another kernel. |
| Guest networks, Wi-Fi, hardware acceleration | There is one bridge with wired clients. |
| IPv6 traffic | With `FAKE_ROUTER_IPV6=1` the rules are generated, but the WAN has no IPv6, LAN clients get only a link-local address and `ip6tables` has no firmware rules. |
| Kernel settings (`rp_filter`, `src_valid_mark`) | `/proc/sys` is read-only, so the writes fail; `route_localnet` is already set. |
| Limits and hangs of httpd, the login | `httpd.js` imitates the known ones only. |
| Speed, RAM, flash, timeouts | The PC is far faster, so a race or a slow `jq` will not show. |
| Install, update, uninstall | The add-on is linked in, not installed; `opkg`, `mount` and `modprobe` are stubs. An update from the UI replaces the mounted build with the released one: `down`, then `up`. |
| Service events under load | The firmware drops an event after waiting about 15 s for the previous one; here they queue. |

A pass here can still fail there:

- `http://127.0.0.1` is a secure context for the browser, a router's `http://` page is not:
  `navigator.clipboard`, `crypto.subtle` and `crypto.randomUUID` exist only here.
- Some BusyBox options work only here: `sleep 0.1`, `pidof -s`, `ps -o`, `nc -l`, `free -m`,
  `df -i`, `tar --exclude` and `--strip-components`, `chmod` and `chown` with `-f`, `-c` or `-v`.

Do the rounds of fixing here and one final pass on a real router for the checks above. In the
report, name which of the two each result came from: a pass here is not "verified on the router".

## When it does not start

- `dist is missing`: build first.
- `did not finish starting` or `stopped while starting`: the container is kept for reading,
  `docker logs fake-router-<name>`. Then `down` and `up`.
- `Set FAKE_ROUTER_FIRMWARE_HOST`: the firmware's web files are not on this machine yet, see
  "Reserve one".
