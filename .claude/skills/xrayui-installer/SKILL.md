---
name: xrayui-installer
description: Change XRAYUI's install, update, downgrade and uninstall lifecycle - install() and uninstall() in src/backend/install.sh, update() in update.sh, the firmware hook lines, the Entware packages and helper binaries it fetches, the tested Xray-core pin, config migrations, and the release tarball the update path downloads. Covers why install() runs on every update and must be idempotent, the xrayui hook-line marker, the release workflow, and how to test lifecycle code without breaking a router in use. Use before editing install.sh, update.sh, version.sh, the hook setup or the release workflow, or when an install, update or uninstall fails on a router.
---

# Install, update and uninstall

XRAYUI has no separate installer. The lifecycle lives in the backend bundle (`dist/xrayui`, from
`src/backend/`) and ships in the release tarball, so every rule for backend shell applies:
POSIX/BusyBox ash, the device quirks in CLAUDE.md, and `/xrayui-check` for the mechanical part.

## How a router gets a version

| Path | What runs |
| --- | --- |
| Fresh install (README, `docs/xrayui/*/install.md`) | `wget` the release tarball to `/tmp`, `rm -rf /jffs/addons/xrayui`, extract into `/jffs/addons`, move `xrayui/xrayui` to `/jffs/scripts/xrayui`, then `sh /jffs/scripts/xrayui install`. |
| Update from the page or `xrayui update [version]` | `update()` in `update.sh`: the same steps from `releases/latest` or `releases/download/v<version>`, through `github_proxy_url`, then the new script's `install`. |
| Downgrade (#409) | The same `update <older>`: an older `install()` runs over settings and config written by a newer version. |
| Core only: `xrayui update xray <ver\|latest>`, the **X-RAY Core** dialog | `switch_xray_version` in `version.sh`; the add-on itself is untouched. |

Consequences:

- **`install()` is the upgrade path.** It runs on every update, so it must be idempotent: no
  duplicated hook lines, cron jobs or settings, and existing config is kept. One-time config
  migrations live there (the "version 0.55.1" `jq_update_file` block) and must be safe to run
  again on an already migrated config.
- A downgrade runs the older code, which cannot know about newer keys. New settings must not
  make an older XRAYUI fail on start; that is why the downgrade asks for confirmation.
- `update()` deletes `/jffs/addons/xrayui` before extracting. A failed extract leaves no page;
  keep that window as short as it is.
- Everything `install()` downloads (Entware packages, helper binaries, geodata) can fail on a
  router with poor GitHub access. Only the critical packages (`sed`, `jq`, `iptables`) abort;
  the rest log and continue. Downloads go through `github_proxy_url` so the **GitHub proxy**
  setting applies.

## What `install()` sets up

- Checks: `nvram jffs2_on` and `jffs2_scripts`, Entware (`/opt/bin/opkg`). Then `opkg update`
  and `opkg upgrade`, which upgrades every Entware package on the router.
- Packages via `install_opkg_package <name> <critical>`. `findutils` and `coreutils-base64` are
  non-critical and may be missing, which is why backend code must work with the firmware `find`
  and without `base64` even where a development router has both.
- Xray-core: only when no `xray` is in PATH, `switch_xray_version "$XRAYUI_TESTED_CORE"`, falling
  back to `latest` (#451). The pin is `XRAYUI_TESTED_CORE` in `_globals.sh`; raising it means
  regenerating `tools/xray-schema/schema.json` in the same commit (`tools/xray-schema/README.md`).
  The opkg package `xray` (scripts and an `S24xray` init script, installed by XRAYUI up to
  0.44.3) starts a second Xray at boot; only `xray` may ever be removed, never `xray-core`, which
  is the binary XRAYUI runs.
- `/opt/etc/xrayui.conf` with defaults when missing (mode 600), then `generate_xray_config`.
- Firmware hooks, each through `setup_script_file <file> <line>`: `nat-start` and
  `firewall-start` (`service_event firewall configure`), `post-mount`
  (`service_event startup &`), `service-event` (maps `xrayui_a_b` page actions to
  `service_event a b`) and `dnsmasq.postconf`.
- `remount_ui`: the page under `/www/user`, `/www/user/xrayui/` links, `/opt/bin/xrayui` as a
  symlink to `/jffs/scripts/xrayui`.
- Add-on settings in `/jffs/addons/custom_settings.txt`: `xray_version` (the XRAYUI version, from
  `XRAYUI_VERSION`) and `xray_startup`.
- Helper binaries into `/opt/share/xrayui`: `xraydatbuilder` (always this repository's
  `releases/latest`, even on a downgrade, and always the one ARM build), and `v2dat`,
  `rtls-scanner` with `Country.mmdb` and `b4sni`, picked by `version_get_arch_name`.
- `logrotate_setup`, `cron_jobs_add`, `update_community_geodata`, `cleanup_stale_asdfiles`, the
  migrations, then a core probe; a missing core ends with an error box and return code 1.

## Hook lines

Every line XRAYUI adds to a `/jffs/scripts/*` file ends with the marker ` #xrayui`.
`clear_script_entries` removes all marked lines from `services-start`, `nat-start`,
`firewall-start`, `post-mount`, `service-event`, `dnsmasq.postconf` and `wan-start` before
`install()` adds the current set, and `uninstall()` calls it too.

- A new hook file goes into `clear_script_entries` as well as into `install()`. A file only in
  `install()` keeps a stale line after an uninstall; one only in `clear_script_entries` is how
  old hooks (`services-start`, `wan-start`) are retired.
- `setup_script_file` matches the whole line with `grep -Fqx` and creates the file with a
  `#!/bin/sh` shebang. Changing a hook line's text is fine: the clear step removes the old one.
- The `post-mount` and `service-event` lines end in `&`: `service_event` always runs in the
  background, and the page learns of completion only through the response file. Keep it that
  way in any new hook that starts a handler.
- `startup` must call `initial_response`, or the page has no response file after a reboot.

## Uninstall

`uninstall()` is interactive: it asks with `read -r` whether to remove custom geodata, backups,
the Entware `xray` package with `/opt/etc/xray`, and `/opt/etc/xrayui.conf`. Its package test,
`opkg list-installed | grep -q '^xray$'`, never matches opkg's `xray - <version>` lines, so the
`xray` package is never removed. It removes every `xray_*` key from `custom_settings.txt`, the
hook lines, the cron jobs and the page. Never run it on a real router unless asked.

## Release

`.github/workflows/build-n-release.yml`, started by hand with a version:

1. Warns when `XRAYUI_TESTED_CORE` is not the latest Xray-core release.
2. `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm run build`.
3. Replaces `XRAYUI_VERSION="1.0.0"` in `dist/xrayui` with the version (`sed`). The source
   always says `1.0.0`; never edit it.
4. Packs `dist/` as `xrayui/` into `asuswrt-merlin-xrayui.tar.gz`, builds
   `xrayui-datbuilder.tar.gz` from `tools/xraydatbuilder`.
5. Creates tag `v<version>` with the `## [<version>]` section of `CHANGELOG.md` as the release
   body. Without that section the run fails, so `[Unreleased]` is renamed before the run
   (`/xrayui-changelog`). Only a pre-release falls back to `[Unreleased]`.

`build.tar.sh [version]` builds, sets the version and packs `asuswrt-merlin-xrayui.tar.gz` locally.
It runs no tests and does not build the datbuilder archive.

## Testing lifecycle code

- `/xrayui-check` first.
- One function: extract it with a `sed` range and pipe it to a shell on the router, with stubs for
  `log_*`. Never source the whole bundle: it ends in the dispatcher.
- A full `install` runs `opkg upgrade` on all Entware packages, re-downloads the helpers and takes
  minutes. Prefer the single function.
- `update <version>` replaces a development build with a release build; say so before running it.
- `uninstall`: only when asked, and with the answers planned.
- A clean-install test needs a router without XRAYUI.

## Changelog

Unlike an installer served from `main`, lifecycle code ships only in a release. A change users
notice (a new prompt, a dependency, a fixed update failure) gets a changelog entry like any
other change.
