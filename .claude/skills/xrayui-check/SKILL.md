---
name: xrayui-check
description: Run XRAYUI's pre-merge checks on the current change - the rules CI does not enforce (no code comments, no em-dash, impersonal text, en/ru/uk/cn translation parity and vue-i18n syntax, docs in both locales and in the sidebar, changelog, BusyBox-safe backend shell, new modules imported, SubmitActions wired to service_event) plus the typecheck, vue-tsc, lint, test and docs suites for the areas the diff touches. Use before a commit or push, before opening or updating a pull request, when asked whether a change is ready or "check my changes", and after finishing any change in this repo.
argument-hint: "[base-ref]"
---

# Pre-merge check

`ci.yml` runs on every push and pull request: `typecheck`, the vue-tsc ratchet, `lint`, `test`
and `build`. Nothing in CI checks the project rules in CLAUDE.md, a missing Russian string or a
bashism that only breaks on the router's BusyBox. This check covers those and tells which CI
suites to run locally first.

## 1. Mechanical checks

```sh
sh .claude/skills/xrayui-check/check.sh          # against the merge base with origin/main
sh .claude/skills/xrayui-check/check.sh <ref>    # a release-fix or stacked branch: pass its base
```

It compares the working tree with the merge base, so commits, staged, unstaged and untracked
files all count, and only added lines are judged: older violations stay unless the lines are
rewritten. Every `FAIL` gets fixed. Every `NOTE` gets a decision that the report states
("changelog: internal refactor, no entry"). Known false positives: a string literal containing
` //`, and `base64 -d` inside a branch already guarded by `which base64` (as in `b64_decode`).
Say so instead of contorting the code.

| Check | Rule |
| --- | --- |
| Em-dash | None in added lines anywhere: code, docs, changelog, translations. |
| Comments | None in added TS, Vue (`//`, `/* */`, `<!-- -->`), SCSS, `App.html`, shell, YAML or Go lines. Directives are code: `eslint-disable*`, `@ts-expect-error`, `# shellcheck`, shebangs. |
| `<%` / `<#` | None in `src/` code or strings that end up in `app.js` (specs excluded): httpd's ASP engine scans the served file. The build refuses it, so a running `pnpm dev` silently stops syncing. |
| Translations | `en`, `ru`, `uk`, `cn` carry the same keys; `de` may lack keys but adds none of its own (`com.Routing.label_ports_policy` is an old orphan). Placeholders match `en` in every locale. vue-i18n message syntax is valid (below). A static `t('key')` in an added line resolves in `en.json`. |
| Text | No you/your/we/our, вы/ваш/мы/наш and the uk, cn forms in added translation and changelog lines (FAIL) or docs lines (NOTE). German is a NOTE: capitalised `Sie` is also "it/they" at a sentence start, and the formal imperative ("Verwenden Sie") is an allowed instruction. No emoji in docs or the changelog. A bullet under `### Fixed` with "now" or "no longer" is a NOTE (`/xrayui-changelog`). |
| Docs | A page under `docs/xrayui/en/` has its mirror under `docs/xrayui/ru/` (the home pages are `docs/xrayui/index.md` and `ru/index.md`; `ru/logs.md` and `ru/swap.md` are Russian only). A new page is in `links_en` and `links_ru` in `.vuepress/config.js`. A one-sided change is a NOTE, as is a `.vue` change with no docs change. |
| Changelog | Code changed with no `CHANGELOG.md` change is a NOTE. Changing the top section when its version is already tagged is a NOTE: new entries go under `[Unreleased]`. |
| Backend shell | For `src/backend/*.sh` and `tools/adsblock/adsblock.sh`: `sh -n` and `busybox sh -n`; no bashisms (`local` is allowed); none of the router traps from CLAUDE.md (`command -v`, `find -maxdepth`/`-type`, `base64`, `tr '[:class:]'`, `flock -w`, `timeout`, `echo -n`, jq regex builtins). A new module has its `import ./x.sh` line in `xrayui.sh`. |
| Actions | Every `SubmitActions` value has a `service_event` branch: `xrayui_a_b_c` runs `xrayui service_event a b c`. |
| Config fields | A `*Objects.ts` change without `SensitiveData.ts` or an `*Objects.spec.ts` change is a NOTE. |
| Core | `custom_settings.xray_version` and a `version-compare` call outside `CoreVersion.ts` are NOTEs: core gating goes through `coreSupports()`. A changed `XRAYUI_TESTED_CORE` without a regenerated `tools/xray-schema/schema.json` fails the xray-schema workflow. |
| Watcher | Only in a checkout with an `.env`, which syncs to a router: the `pnpm dev` watcher is running, and `dist/app.js` is not older than the last saved source. Otherwise the last build failed and the router does not have the change. |

vue-i18n compiles every string, so three characters are syntax, verified against the installed
vue-i18n 11:

- `@` starts a linked message: `admin@example.com` throws "Invalid linked format". Write `{'@'}`.
- `|` separates plural forms: `tcp | udp` renders as `tcp`, with no error. Write `{'|'}`.
- `{` opens a placeholder: anything but `{name}` or `{0}` throws. Write `{'{'}` and `{'}'}`.

## 2. Suites

Run every command the script prints under `Run next:`, from the checkout root, one per call,
and wait for each result.

- `pnpm run typecheck:vue` is not a gate: CI fails only above the `CAP` in `ci.yml` (the script
  prints it). A count below the cap means lowering `CAP` in the same change.
- `pnpm run lint` has a `--max-warnings` ratchet in `package.json`; the same applies. Never run
  `lint:fix`: it rewrites files the change does not touch.
- `pnpm test` runs the frontend specs and the backend shell harnesses (under `busybox sh` too
  when installed). The jq shim in `tests/backend/*/bin/jq` rejects regex builtins only in code
  those harnesses reach.
- `pnpm run build` writes only `dist/`. Where `pnpm dev` is running, that watcher is the build: a
  second one races it.
- `docs/` is its own package: `pnpm -C docs install --frozen-lockfile` (its `prepare` script
  regenerates the changelog pages) before `pnpm -C docs docs:build`.
- ShellCheck is not installed by default. The static binary goes in `~/.local/bin` (command in
  CLAUDE.md), never in the checkout. Whole files are checked, so older findings show too: judge
  the ones on changed lines. A new SC3xxx other than SC3043 is a real bashism.

## 3. What the script cannot see

Read the diff for these:

- A new config field: the four steps under "Adding a config field" in CLAUDE.md
  (`normalize()` strips Xray defaults, `CORE_FEATURES` for core-dependent fields,
  `SensitiveData.ts` for anything sensitive, control + strings + docs).
- A new backend action: the steps under "Adding a backend action", and the handler ends with
  `update_loading_progress "..." 100`, or the page polls forever.
- A shell helper called as `$(fn)` prints only its result: `log_*` and `printlog` go to `>&2`.
- Anything added to `initial_response` stays cheap: it is the jq-heavy hot path.
- The locales of a string or a page say the same thing; the key check only compares keys.
- Visible UI changed: the matching docs page (`/xrayui-docs`), raised in chat if the request did
  not cover docs.

## 4. Report

One table: check, result (pass, fail, not run), and for a fail the first lines of output or for
a not-run the reason. A suite that did not run is never reported as passing. End with the list
of what has to change before the branch can merge, or say plainly that nothing does.
