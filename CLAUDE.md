# XRAYUI

XRAYUI is a web UI add-on for ASUSWRT-Merlin routers that manages an Xray-core daemon. The
backend is POSIX shell run by the firmware's hooks, a fresh shell per request with no UI
daemon. The frontend is a Vue 3 + TypeScript SPA served by the router's stock httpd as an ASP
page. Routers are slow, short on RAM and run from flash: that is why the UI state is
pre-generated into a response file, the frontend polls instead of waiting, and config
submissions are chunked and stripped of defaults.

## Layout

| Path | What |
| --- | --- |
| `src/App.html` | ASUSWRT ASP template, built to `dist/index.asp`. Its `<% ... %>` tags are evaluated by the router's httpd and are real; JSON-producing tags stay inside the `<xmp hidden>` data islands. |
| `src/App.vue`, `src/App.ts` | Boot: Engine, `SubmitActions.initResponse`, response polling, `provide()` of `xrayConfig` and `uiResponse`. vue-i18n with `fallbackLocale: 'en'`. |
| `src/components/` | Mirrors Xray's model: `inbounds/`, `outbounds/`, `transport/`, `security/`, `modals/`, `clients/`, `asus/` (router page chrome). `GeneralOptionsModal` is split into `.vue` and `.ts` (hydrate/persist); keep both in step. |
| `src/modules/` | `Engine.ts` (`SubmitActions`, payload chunking, `executeWithLoadingProgress`), the config classes (`XrayConfig`, `InboundObjects`, `OutboundObjects`, `TransportObjects`, `CommonObjects`), `CoreVersion.ts`, `SensitiveData.ts`, `DnsLeakProtection.ts`, `parsers/` (share links; the Hysteria parser returns a finished outbound and skips the shared network/security step). Specs sit next to the code as `*.spec.ts`. |
| `src/backend/` | Shell modules. `xrayui.sh` is the only entry point: its `import ./x.sh` lines are not shell, they are inlined at build time into `dist/xrayui`, so no `.sh` file runs on its own. A new module needs its `import` line there. |
| `src/translations/` | UI strings: `en`, `ru`, `uk`, `cn`, `de`. |
| `tests/backend/` | Jest specs that run backend shell code through harnesses (under BusyBox `sh` when it is installed), with a `jq` shim that rejects regex builtins. |
| `docs/` | VuePress site, its own package. Pages in `docs/xrayui/en/` and `docs/xrayui/ru/`, sidebar in `docs/xrayui/.vuepress/config.js`. |
| `vite.config.ts`, `vite.sync.js` | Build, shell-import inlining, a check that fails the build when `app.js` contains `<%` or `<#`, and the SFTP sync to the router. |

On the router the add-on hooks `/jffs/scripts/post-mount`, `nat-start` and `service-event`. Boot
runs `post-mount` -> `xrayui service_event startup &`, and `startup` must call
`initial_response`, or the UI has no response file to read.

## Build and test

`pnpm run build` writes `dist/`. `pnpm dev` builds on every save and uploads the result over SFTP
to the router configured in `.env`: never start it, or `watch`, `watch-prod` and
`node vite.sync.js`, unless asked. To try a build in a browser with a running backend, without
using a router for it, use the `xrayui-fake-router` skill.

```sh
pnpm test                # jest: frontend specs and the tests/backend shell harnesses
pnpm run typecheck       # tsc --noEmit; does not look inside .vue files
pnpm run typecheck:vue   # vue-tsc; CI caps its error count (ratchet in .github/workflows/ci.yml)
pnpm run lint            # eslint with a --max-warnings ratchet
pnpm run verify          # typecheck + lint + test
shellcheck --shell=sh --exclude=SC3043,SC2034,SC1091 src/backend/<file>.sh
```

CI runs typecheck, the vue-tsc ratchet, lint, test and build, and no shell linting. Where
ShellCheck is not installed, a static binary needs no root:
`curl -sL https://github.com/koalaman/shellcheck/releases/download/v0.10.0/shellcheck-v0.10.0.linux.x86_64.tar.xz | tar -xJ`.
In that command, SC3043 is `local` (allowed), SC1091 the inlined imports. Any other SC3xxx is a
real bashism. SC2086 fires on some deliberate word splitting (`printf '%s\n' $list`); judge
each one.

`build.tar.sh` builds the release tarball. The docs build with `pnpm docs:build` in `docs/`.

## Conventions

- **No comments in source code.** TS, Vue, shell, anywhere. This includes code taken over from
  a contributor or a PR: strip its comments as part of the work. Explanations go in the chat
  reply or the commit message. Comments that predate the rule stay unless the code around them
  is rewritten.
- **No em-dash** in code, docs, changelog, commit messages or chat replies. Plain hyphen.
  Replace any em-dash in text being rewritten.
- **POSIX / BusyBox ash only** in `src/backend/` and anything that reaches the router. No
  `[[ ]]`, arrays, `function`, `source` (use `.`), `<<<`, `<(...)`, `$'...'`, `${v^^}`, `+=`,
  `echo -e`/`-n` (use `printf`). `local` is fine. Router traps ShellCheck cannot see:
  no `command` builtin (use `which`), BusyBox `find` without `-maxdepth`/`-type`, no `base64`
  applet (use `b64_decode`), `tr` without character classes, `flock` without `-w`, and jq
  without regex (`test`, `match`, `sub`, `gsub`, `capture`, `scan`, `splits` all fail). `printf`,
  `echo` and `[` are external binaries there, so one argument over 128 KiB fails: stream large
  data through files. A failed redirection on a special builtin (`: >/bad/path`) ends the script,
  even inside an `if`.
- **A shell helper called as `$(fn)` prints only its result on stdout.** `printlog` and every
  `log_*` write to stdout, so inside such a helper they go to `>&2`, as do side effects.
- **User-facing text is impersonal**: changelog, translations, docs. No you/your/we/our, no
  вы/ваш/мы/наш and the same in uk, de and cn. Describe the setting or the behaviour;
  recommendations are passive ("version 2 is recommended", "рекомендуется").
  Imperative field instructions are fine ("Select the protocol version").
- **UI strings**: en, ru, uk and cn carry every key, de about two thirds (it falls back to en).
  A new key goes into en, ru, uk and cn in the same change. Run the pronoun check from the
  `xrayui-changelog` skill over the translations after editing them.
- **Docs are bilingual**: every docs change lands in `docs/xrayui/en/` and `docs/xrayui/ru/`
  together. No emoji anywhere in docs, mermaid labels included. Use the `xrayui-docs` skill.
  When a `.vue` change alters visible UI, check the matching docs page and raise it in chat,
  unless the request already covers the docs.
- **Changelog**: only the root `CHANGELOG.md`, English, in the Keep a Changelog 2.0.0 format;
  new entries go under `[Unreleased]`. The docs `prepare` script generates
  `docs/xrayui/{en,ru}/changelog.md` from it; those copies are gitignored. Internal refactors
  with no visible effect get no entry. Use the `xrayui-changelog` skill.
- **Never gate on `custom_settings.xray_version`**: it is the XRAYUI version, not the core's.

## Adding a config field

1. The field on its class in `src/modules/*Objects.ts`. If Xray has a default for it, strip
   that value in `normalize()` (which returns `undefined` when nothing is left) and add a
   normalize case to the matching spec. The firmware rejects oversized form values, so every
   default that rides along costs payload.
2. Depends on the core version: an entry in `CORE_FEATURES` in `src/modules/CoreVersion.ts` and
   `coreSupports()` at the use site, never an ad hoc version compare. Unknown core (`0.0.0`)
   counts as the newest.
3. Can hold a credential, server address, key or share link: register it in
   `src/modules/SensitiveData.ts` with a case in `SensitiveData.spec.ts`, or **Hide sensitive
   data** leaks it when users post their config.
4. The control, its strings (en, ru, uk, cn), and the docs page in both locales.

## Adding a backend action

A `SubmitActions` entry in `src/modules/Engine.ts`, the matching branch under `service_event`
in `src/backend/xrayui.sh`, the function in its module, and `update_loading_progress "..." 100`
at the end so the frontend stops polling. `service_event` always runs in the background; the
frontend learns of completion only through the response file's `loading` field. Anything added
to the UI response must be cheap: `initial_response` is the jq-heavy hot path on single-core
routers.

## Skills

- `xrayui-check` before a change is called done, committed or pushed: the project rules CI does
  not check, and which CI suites to run.
- `xrayui-changelog` for any `CHANGELOG.md` entry, including regrouping a version and cutting a release.
- `xrayui-docs` for a documentation page in both locales, the sidebar and images.
- `xrayui-fake-router` for testing the UI and the backend in a router container. Only its first start needs a
  real router, to copy the firmware's web files.
- `xrayui-installer` for the install, update, downgrade and uninstall lifecycle, hooks and releases.

This file and the `xrayui-*` skills are public. Router addresses, host names, accounts and
anything about one person's setup belong in `CLAUDE.local.md`, which is gitignored.
