---
name: xrayui-changelog
description: Write or edit an entry in XRAYUI's CHANGELOG.md, or regroup a version block. Use whenever a change needs to be recorded for a release, when asked to "add a changelog entry", when cutting a version, when editing existing changelog wording, or after checking translations for personal pronouns.
---

# Changelog entry

XRAYUI has one changelog: the root `CHANGELOG.md`, in English. It follows
[Keep a Changelog 2.0.0](https://keepachangelog.com/en/2.0.0/) since 2026-12-16; the
flat list with `FIXED:` and `ADDED:` prefixes is retired. The docs `prepare` script
generates `docs/xrayui/{en,ru}/changelog.md` from it; those files are gitignored, never edited.

## Shape

```
## [Unreleased]

### Added

- The **Outbounds** list marks in purple the outbound a balancer sends new connections to.

### Changed

- DNS restarts less often when the rules have not changed.

### Fixed

- **Stop** could leave a second copy of Xray running, so the page still showed Xray as running.
```

- The intro is the one line under `# Changelog`; it stays one line.
- Six sections, in this order, and no others: `Added`, `Changed`, `Deprecated`, `Removed`,
  `Fixed`, `Security`. Empty ones are left out. An improvement is `Changed`.
- `Fixed` or `Changed`: if the old behaviour was a defect it is `Fixed`, if it was intended it is
  `Changed`.
- `Security` is for vulnerabilities and leaked private data. A CVE number comes first.
- A bullet starts with `**Breaking:**` when a setting, a saved configuration or a command stops
  working as before or needs action after the update. It stays in its own section.
- Bold marks UI labels exactly as the UI shows them (**Apply**, **General Options**,
  **Auto-fallback pool**). There is no bold summary sentence.
- An issue link closes the bullet, written inline:
  `([#405](https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/issues/405))`. Not as a
  reference link: the section is copied alone into the release notes and the update dialog.
- Order bullets inside a section by user impact, most noticeable first.

## Which version

New entries go under `## [Unreleased]`, whatever the branch is called. Released sections stay as
they are unless asked.

To cut version X after the released version P:

1. Regroup the section, then rename `## [Unreleased]` to `## [X] - YYYY-MM-DD` and put a new,
   empty `## [Unreleased]` above it.
2. In the link definitions at the end of the file, point `[Unreleased]` at `vX...HEAD` and add
   `[X]: https://github.com/DanielLavrushin/asuswrt-merlin-xrayui/compare/vP...vX` below it. P is
   the previous version in the file, not the previous tag: interim releases have no entry.

The release workflow publishes the section of the version it is started with and fails when there
is none. Only a pre-release falls back to `[Unreleased]`.

## Collapse a release's worth of work into few bullets

**A feature is one bullet, however many commits, settings or files it took.** The unit is
what a user gained, not what was built.

- Merge every bullet that shares the sentence a user would say. A new option, the UI that
  shows it and the backend that applies it are one bullet.
- A defect found and fixed while building the feature belongs inside the feature's bullet,
  not beside it: it was never shipped broken.
- Check each `Fixed` bullet against the last released tag. A symptom that existed only in
  unreleased work was never shipped and goes.
- Split only when the reader is genuinely different: a change that affects users who never
  touch the new feature earns its own bullet.
- Prefer the fix over the mechanism. Three symptoms of one root cause are one bullet.
- Merging is where errors creep in. Re-verify every merged bullet against its sources: a
  regroup can drop a condition, chain a cause onto the wrong symptom or widen a scope.

A version with more than about six bullets usually means the grouping was not done.

**Re-read the whole section, not the line just added.** Entries get written one at a time in
whichever session the piece landed, each reads fine alone, and the count creeps up unseen.
After any session that touches the changelog, re-read the entire version section and regroup it.

## The style rule that matters most

**A `Fixed` bullet describes only the problem.**

The heading already says it was fixed. The bullet is the symptom the user saw, then its cause, and
it stops there. Never state the remedy: not as a promise, not as a neutral present-tense
sentence, not as a pointer to where a new warning appears. If a `Fixed` line feels unfinished,
that is the rule working: delete the last sentence.

Only `Added` and `Changed` bullets say what the thing does, because there the change is the
content.

**Hard ban on promise closers.** Never "now does X", "now works", "is now", "no longer", and
dropping the "now" is not a way round it: a present-tense sentence stating the fixed behaviour
is the same remedy sentence.

- Bad: `- **Stop** could leave a second copy of Xray running, such as one started at boot by an old Entware Xray package, so the page still showed Xray as running. Such copies are now stopped too, and **Stop** shows an error when Xray keeps running.`
- Good: `- **Stop** could leave a second copy of Xray running, such as one started at boot by an old Entware Xray package, so the page still showed Xray as running.`

When a fix also brings behaviour a user has to know about, such as a renamed option or an
**Apply** that refuses a setting, that behaviour gets its own `Changed` bullet. A remedy that
follows from the symptom gets nothing.

## Voice

- Written for people whose only contact with the router is its web UI. Describe the effect a
  user sees, not the code: no chain names, fwmarks, syscalls, kernel modules, library names,
  jq or function names unless a user needs them to act.
- Impersonal: no you/your/we/our. "Restarting Xray sometimes left you without a connection"
  becomes "Restarting Xray sometimes left the connection down."
- Plain language, no marketing, no exclamation. No em-dash anywhere; plain hyphen.
- **Short.** One bullet is one user story: one sentence for the symptom or the gain, then at
  most two short sentences for the cause or the detail a user needs (a new option, where it
  lives). One idea per sentence. When a sentence needs a colon or a chain of "which", "where",
  "while", "so", split it. Then delete every clause that does not change what a user learns.
- Refer to UI locations the way the UI labels them ("in **General Options**").
- Tool-level cleanups and refactors with no visible effect get no entry.

## Procedure

1. Read the `[Unreleased]` section and the version below it for the voice.
2. Choose the section, and add its heading when it is missing.
3. Write the bullet. In `Fixed`, scan it for "now", "no longer", and a closing present-tense verb
   that states the fixed behaviour (works, shows, stays, applies, keeps, is used). Delete that
   clause.
4. Run the pronoun check below.
5. Re-read the whole `[Unreleased]` section and regroup it.
6. `/xrayui-check` before the change is called done.

If changelog writing is delegated to a subagent, its brief carries the short-bullet rule, the
Fixed-describes-only-the-problem rule and the promise-closer ban verbatim.

## Pronoun check

`/xrayui-check` runs it on added lines of the changelog, the translations and the docs. For
whole files, run from the repo root:

```sh
python3 - <<'PY'
import json, re
pats = {'en': (r'\b(you|your|yours|we|our|us)\b', re.I), 'ru': (r'\b(вы|вас|вам|ваш\w*|мы|нам|наш\w*)\b', re.I),
        'uk': (r'\b(ви|вас|вам|ваш\w*|ми|нам|наш\w*)\b', re.I), 'de': (r'\b(Sie|Ihnen|Ihr\w*|[Ww]ir|[Uu]ns\w*)\b', 0),
        'cn': (r'(您|你|我们)', 0)}
for loc, (pat, fl) in pats.items():
    hits = []
    def walk(o, p=''):
        if isinstance(o, dict):
            for k, v in o.items(): walk(v, f'{p}.{k}')
        elif isinstance(o, str) and re.search(pat, o, fl): hits.append(p)
    walk(json.load(open(f'src/translations/{loc}.json', encoding='utf-8')))
    print(loc, len(hits)); [print('  ', h) for h in hits[:10]]
for block in open('CHANGELOG.md', encoding='utf-8').read().split('\n## ')[1:3]:
    print('changelog', block.split('\n')[0], re.findall(pats['en'][0], block, re.I))
PY
```

German is case-sensitive: formal `Sie`/`Ihr` is capitalised, and lowercase `sie`/`ihr` mean
she, they or her. On 2026-11-08 it reported en 4, ru 1, uk 1, cn 1, de 12. Fix new and edited strings; rewriting the old ones is a separate change
to offer, not to do.
