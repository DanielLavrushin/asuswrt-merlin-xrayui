#!/bin/sh
set -u

skill_dir=$(cd "$(dirname "$0")" && pwd) || exit 2
root=$(git rev-parse --show-toplevel 2>/dev/null) || {
  echo "xrayui-check: run it inside an XRAYUI checkout" >&2
  exit 2
}
cd "$root" || exit 2
if [ ! -f src/backend/xrayui.sh ] || [ ! -f src/modules/Engine.ts ]; then
  echo "xrayui-check: $root is not an XRAYUI checkout" >&2
  exit 2
fi

ref=${1:-origin/main}
base=$(git merge-base HEAD "$ref" 2>/dev/null) || {
  echo "xrayui-check: no merge base with $ref; run git fetch origin or pass a base ref" >&2
  exit 2
}

worktree=0
[ -f "$root/.git" ] && worktree=1

tmp=$(mktemp -d "${TMPDIR:-/tmp}/xrayui-check.XXXXXX") || exit 2
trap 'rm -rf "$tmp"' EXIT
trap 'exit 130' INT TERM

fails=0
notes=0
fail() {
  fails=$((fails + 1))
  printf 'FAIL  %s\n' "$*"
}
note() {
  notes=$((notes + 1))
  printf 'NOTE  %s\n' "$*"
}
detail() {
  head -n 20 "$1" | sed 's/^/        /'
  lines=$(wc -l < "$1" | tr -d ' ')
  if [ "$lines" -gt 20 ]; then
    printf '        ... and %s more\n' $((lines - 20))
  fi
}
has() {
  grep -Eq -- "$1" "$tmp/changed"
}
tabbed() {
  awk -F '\t' -v k="$2" '$1 == k { if (NF > 2) print $3 "  (" $2 ")"; else print $2 }' "$1"
}

git diff --name-only --no-renames "$base" > "$tmp/tracked"
git ls-files --others --exclude-standard | grep -Ev '^node_modules$' > "$tmp/untracked"
git diff --name-only --no-renames --diff-filter=A "$base" > "$tmp/added_files"
cat "$tmp/untracked" >> "$tmp/added_files"
sort -u "$tmp/tracked" "$tmp/untracked" > "$tmp/changed"
if [ ! -s "$tmp/changed" ]; then
  echo "xrayui-check: nothing changed against $ref"
  exit 0
fi
printf 'xrayui-check: %s changed files against %s (%s)%s\n\n' "$(wc -l < "$tmp/changed" | tr -d ' ')" "$ref" "$(git rev-parse --short "$base")" "$([ "$worktree" = 1 ] && echo ', worktree')"

git diff -U0 --no-color --no-ext-diff --no-renames "$base" > "$tmp/diff"
awk -f "$skill_dir/added-lines.awk" "$tmp/diff" > "$tmp/added"
while IFS= read -r f; do
  if [ -f "$f" ] && grep -Iq . "$f" 2>/dev/null; then
    awk -v file="$f" '{ print file ":" FNR ":" $0 }' "$f" >> "$tmp/added"
  fi
done < "$tmp/untracked"
grep -Ev '^(\.codegraph/[^:]*|(docs/)?pnpm-lock\.yaml|tools/xray-schema/schema\.json|tools/extracted_commands\.txt|tests/test-results/[^:]*|tests/backend/__snapshots__/[^:]*):' "$tmp/added" > "$tmp/scan"

emdash=$(printf '\342\200\224')
grep -F -- "$emdash" "$tmp/scan" > "$tmp/emdash"
if [ -s "$tmp/emdash" ]; then
  fail "em-dash in added lines; use a plain hyphen:"
  detail "$tmp/emdash"
fi

awk -f "$skill_dir/comments.awk" "$tmp/scan" > "$tmp/comments"
if [ -s "$tmp/comments" ]; then
  fail "comments in added code; explanations go in the chat reply or the commit message:"
  detail "$tmp/comments"
fi

grep -E '^src/[^:]+\.(ts|vue|json):[0-9]+:.*<[%#]' "$tmp/scan" | grep -Ev '^[^:]+\.spec\.ts:' > "$tmp/asp"
if [ -s "$tmp/asp" ]; then
  fail "<% or <# in code bundled into app.js: httpd's template engine cuts or hangs on it, and the build refuses it (so the watcher stops syncing):"
  detail "$tmp/asp"
fi

grep -E '^(src/[^:]+\.(ts|vue)|src/App\.html):[0-9]+:.*custom_settings.*xray_version' "$tmp/scan" | grep -Ev '^[^:]+\.spec\.ts:' > "$tmp/xrayver"
if [ -s "$tmp/xrayver" ]; then
  note "custom_settings.xray_version is the XRAYUI version: fine for XRAYUI's own version, never for gating on the Xray core (coreSupports() in CoreVersion.ts):"
  detail "$tmp/xrayver"
fi
grep -E '^src/[^:]+\.(ts|vue):[0-9]+:.*(from .version-compare.|vCompare\()' "$tmp/scan" | grep -v '^src/modules/CoreVersion\.ts:' > "$tmp/vcompare"
if [ -s "$tmp/vcompare" ]; then
  note "a version compare outside CoreVersion.ts: if it gates on the Xray core, that is a CORE_FEATURES entry and coreSupports():"
  detail "$tmp/vcompare"
fi

if command -v node >/dev/null 2>&1; then
  node "$skill_dir/i18n.mjs" src/translations "$tmp/scan" > "$tmp/i18n" 2>&1
  tabbed "$tmp/i18n" FAIL > "$tmp/i18n_fail"
  tabbed "$tmp/i18n" NOTE > "$tmp/i18n_note"
  if [ -s "$tmp/i18n_fail" ]; then
    fail "UI strings (en, ru, uk, cn carry every key; de may lack keys):"
    detail "$tmp/i18n_fail"
  fi
  if [ -s "$tmp/i18n_note" ] && has '^src/translations/'; then
    note "UI strings:"
    detail "$tmp/i18n_note"
  fi
  node "$skill_dir/prose.mjs" "$tmp/scan" > "$tmp/prose" 2>&1
  tabbed "$tmp/prose" FAIL > "$tmp/prose_fail"
  tabbed "$tmp/prose" NOTE > "$tmp/prose_note"
  if [ -s "$tmp/prose_fail" ]; then
    fail "user-facing text:"
    detail "$tmp/prose_fail"
  fi
  if [ -s "$tmp/prose_note" ]; then
    note "user-facing text (docs lines carried over from older text may keep their wording; new and rewritten text may not):"
    detail "$tmp/prose_note"
  fi
else
  note "node not found: skipped the translation, pronoun and emoji checks"
fi

docs=docs/xrayui
counterpart() {
  case $1 in
    "$docs/index.md") echo "$docs/ru/index.md" ;;
    "$docs/ru/index.md") echo "$docs/index.md" ;;
    "$docs/en/"*) echo "$docs/ru/${1#"$docs/en/"}" ;;
    "$docs/ru/"*) echo "$docs/en/${1#"$docs/ru/"}" ;;
  esac
}
ru_only='^docs/xrayui/ru/(logs|swap)\.md$'
grep -E '^docs/xrayui/(index|(en|ru)/[^/]+)\.md$' "$tmp/changed" | grep -Ev '/changelog\.md$' > "$tmp/docs" || true
: > "$tmp/docs_missing"
: > "$tmp/docs_one_side"
: > "$tmp/docs_sidebar"
while IFS= read -r page; do
  other=$(counterpart "$page")
  [ -n "$other" ] || continue
  if [ -e "$page" ] && [ ! -e "$other" ]; then
    printf '%s\n' "$page" | grep -Eq "$ru_only" || echo "$other is missing" >> "$tmp/docs_missing"
  elif ! grep -qxF -- "$other" "$tmp/changed"; then
    printf '%s\n' "$page" | grep -Eq "$ru_only" || echo "$page" >> "$tmp/docs_one_side"
  fi
  if grep -qxF -- "$page" "$tmp/added_files"; then
    case $page in
      "$docs/en/"* | "$docs/ru/"*)
        link="/${page#"$docs/"}"
        grep -qF "'$link'" "$docs/.vuepress/config.js" || echo "$link is not in links_en/links_ru in $docs/.vuepress/config.js" >> "$tmp/docs_sidebar"
        ;;
    esac
  fi
done < "$tmp/docs"
if [ -s "$tmp/docs_missing" ]; then
  fail "a docs page exists in one locale only:"
  detail "$tmp/docs_missing"
fi
if [ -s "$tmp/docs_sidebar" ]; then
  fail "a new docs page is missing from the sidebar:"
  detail "$tmp/docs_sidebar"
fi
if [ -s "$tmp/docs_one_side" ]; then
  note "docs page changed in one locale only; a correction in one locale applies to the other:"
  detail "$tmp/docs_one_side"
fi
if grep -Eq '^src/.+\.vue$' "$tmp/changed" && ! has '^docs/'; then
  note "a .vue file changed with no docs change: if visible UI changed, check the matching page (/xrayui-docs) and raise it in chat"
fi

changelog=0
has '^CHANGELOG\.md$' && changelog=1
if grep -E '^(src|tools/adsblock)/' "$tmp/changed" | grep -Evq '\.spec\.ts$' && [ "$changelog" = 0 ]; then
  note "code changed with no CHANGELOG.md entry; a change users can see gets one (/xrayui-changelog), an internal refactor does not"
fi
if [ "$changelog" = 1 ]; then
  top=$(grep -m 1 '^## \[' CHANGELOG.md | sed 's/^## \[\([^]]*\)\].*/\1/')
  if [ -n "$top" ] && git rev-parse -q --verify "refs/tags/v$top" >/dev/null; then
    block() {
      awk -v v="## [$top]" 'index($0, v) == 1 { on = 1; next } on && /^## \[/ { exit } on' "$1"
    }
    git show "v$top:CHANGELOG.md" > "$tmp/cl_released" 2>/dev/null
    block "$tmp/cl_released" > "$tmp/cl_old"
    block CHANGELOG.md > "$tmp/cl_new"
    if ! cmp -s "$tmp/cl_old" "$tmp/cl_new"; then
      note "the top CHANGELOG.md block [$top] is already released (tag v$top): new entries go under [Unreleased]; editing released wording is only for when it was asked"
    fi
  fi
  bullets=$(awk '/^## \[/ { n++; next } n == 1 && /^- / { c++ } n > 1 { exit } END { print c + 0 }' CHANGELOG.md)
  if [ "$bullets" -gt 6 ] && ! git rev-parse -q --verify "refs/tags/v$top" >/dev/null; then
    note "the unreleased top block has $bullets bullets: re-read the whole block and regroup it (/xrayui-changelog)"
  fi
fi

grep -E '^(src/backend/.+\.sh|tools/adsblock/adsblock\.sh)$' "$tmp/changed" > "$tmp/shell" || true
if [ -s "$tmp/shell" ]; then
  : > "$tmp/syntax"
  while IFS= read -r f; do
    [ -f "$f" ] || continue
    sh -n "$f" 2>> "$tmp/syntax" || echo "sh -n failed: $f" >> "$tmp/syntax"
    if command -v busybox >/dev/null 2>&1; then
      busybox sh -n "$f" 2>> "$tmp/syntax" || echo "busybox sh -n failed: $f" >> "$tmp/syntax"
    fi
  done < "$tmp/shell"
  if [ -s "$tmp/syntax" ]; then
    fail "shell that does not parse:"
    detail "$tmp/syntax"
  fi
  command -v busybox >/dev/null 2>&1 || note "busybox not found: shell was parsed with sh -n only"

  awk -f "$skill_dir/posix-sh.awk" "$tmp/scan" > "$tmp/posix"
  tabbed "$tmp/posix" FAIL > "$tmp/posix_fail"
  tabbed "$tmp/posix" NOTE > "$tmp/posix_note"
  if [ -s "$tmp/posix_fail" ]; then
    fail "backend shell that breaks on the router's BusyBox ash or Entware jq:"
    detail "$tmp/posix_fail"
  fi
  if [ -s "$tmp/posix_note" ]; then
    note "backend shell probes:"
    detail "$tmp/posix_note"
  fi

  : > "$tmp/imports"
  grep -E '^src/backend/[^/]+\.sh$' "$tmp/added_files" | while IFS= read -r f; do
    name=${f#src/backend/}
    [ "$name" = xrayui.sh ] && continue
    grep -qx "import ./$name" src/backend/xrayui.sh || echo "$f has no 'import ./$name' line in src/backend/xrayui.sh" >> "$tmp/imports"
  done
  if [ -s "$tmp/imports" ]; then
    fail "a new backend module is not inlined into dist/xrayui:"
    detail "$tmp/imports"
  fi
fi

if has '^src/modules/Engine\.ts$|^src/backend/xrayui\.sh$'; then
  awk -f "$skill_dir/actions.awk" src/modules/Engine.ts src/backend/xrayui.sh > "$tmp/actions"
  if [ -s "$tmp/actions" ]; then
    fail "SubmitActions with no service_event branch (the service-event hook runs 'xrayui service_event <value without xrayui_, _ as spaces>'):"
    detail "$tmp/actions"
  fi
fi

if grep -E '^src/modules/[A-Za-z]+Objects\.ts$' "$tmp/changed" > "$tmp/objects"; then
  if ! has '^src/modules/SensitiveData\.ts$'; then
    note "config classes changed with no SensitiveData.ts change: a field that can hold a credential, address, key or link is registered there with a SensitiveData.spec.ts case"
  fi
  if ! grep -Eq '^src/modules/[A-Za-z]+Objects\.spec\.ts$' "$tmp/changed"; then
    note "config classes changed with no *Objects.spec.ts change: a field with an Xray default is stripped in normalize() with a spec case"
  fi
fi

if git diff "$base" -- src/backend/_globals.sh | grep -q '^[-+]XRAYUI_TESTED_CORE='; then
  if ! has '^tools/xray-schema/schema\.json$'; then
    fail "XRAYUI_TESTED_CORE changed without tools/xray-schema/schema.json: the xray-schema workflow fails; regenerate it in the same commit (tools/xray-schema/README.md)"
  fi
fi

grep -E '^src/' "$tmp/changed" | grep -Ev '\.(spec|d)\.ts$' > "$tmp/built" || true
if [ -f .env ] && [ -s "$tmp/built" ]; then
  if ! pgrep -f 'vite(\.js)? build.*--watch' >/dev/null 2>&1; then
    note "the pnpm dev watcher is not running: nothing in this checkout reaches the router, and no build has proved it compiles"
  elif [ -f dist/app.js ]; then
    built=$(stat -c %Y dist/app.js 2>/dev/null || echo 0)
    newest=0
    while IFS= read -r f; do
      [ -f "$f" ] || continue
      m=$(stat -c %Y "$f" 2>/dev/null || echo 0)
      [ "$m" -gt "$newest" ] && newest=$m
    done < "$tmp/built"
    if [ "$newest" -gt $((built + 15)) ]; then
      fail "dist/app.js is older than the last saved source: the watcher's build failed (its error is in the pnpm dev terminal) and the router does not have this change"
    fi
  fi
fi

shellcheck_files=""
shellcheck=0
if [ -s "$tmp/shell" ]; then
  shellcheck_files=$(tr '\n' ' ' < "$tmp/shell")
  if command -v shellcheck >/dev/null 2>&1; then
    shellcheck=1
  else
    note "shellcheck not installed: put the static binary in ~/.local/bin (download command in CLAUDE.md), never in the checkout, and run it on the changed shell files"
  fi
fi

echo
echo "Run next:"
suites=0
suite() {
  suites=$((suites + 1))
  printf '  %s\n' "$*"
}
if has '^(src|tests)/|^(package\.json|pnpm-lock\.yaml|tsconfig\.json|jest\.config\.ts|eslint\.config\.mjs|babel\.config\.js|vite\.config\.ts)$'; then
  cap=$(sed -n 's/^[[:space:]]*CAP=\([0-9][0-9]*\).*/\1/p' .github/workflows/ci.yml | head -n 1)
  suite "pnpm run typecheck"
  suite "pnpm run typecheck:vue 2>&1 | grep -cE 'error TS[0-9]+'   # CI fails above ${cap:-?}"
  suite "pnpm run lint"
  suite "pnpm test"
  if [ ! -f .env ]; then
    suite "pnpm run build"
  fi
fi
if [ -n "$shellcheck_files" ] && [ "$shellcheck" = 1 ]; then
  suite "shellcheck --shell=sh --exclude=SC3043,SC2034,SC1091 $shellcheck_files"
fi
if has '^docs/|^CHANGELOG\.md$'; then
  [ -d docs/node_modules ] || suite "pnpm -C docs install --frozen-lockfile"
  suite "pnpm -C docs docs:build"
fi
if [ "$suites" -eq 0 ]; then
  echo "  nothing beyond the checks above"
fi

printf '\nxrayui-check: %s failed, %s notes\n' "$fails" "$notes"
[ "$fails" -eq 0 ]
