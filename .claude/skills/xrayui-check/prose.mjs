import { existsSync, readFileSync } from "node:fs";

const scanFile = process.argv[2];
if (!scanFile) {
  console.error("usage: node prose.mjs <added-lines>");
  process.exit(2);
}

const word = (alts, flags) => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alts})(?![\\p{L}\\p{N}_])`, flags);
const PRONOUNS = {
  en: word("you|your|yours|yourself|yourselves|we|our|ours|ourselves|us", "iu"),
  ru: word("вы|вас|вам|вами|ваш\\p{L}*|мы|нас|нам|нами|наш\\p{L}*", "iu"),
  uk: word("ви|вас|вам|вами|ваш\\p{L}*|ми|нас|нам|нами|наш\\p{L}*", "iu"),
  de: word("Sie|Ihnen|Ihr\\p{L}*|[Ww]ir|[Uu]ns\\p{L}*", "u"),
  cn: /您|你|我们/u,
};
const EMOJI = /\p{Emoji_Presentation}|️/u;
const PROMISE = word("now|no longer", "iu");

const fixedLines = new Set();
if (existsSync("CHANGELOG.md")) {
  let heading = "";
  readFileSync("CHANGELOG.md", "utf8").split("\n").forEach((line, i) => {
    if (line.startsWith("#")) heading = line;
    else if (heading === "### Fixed") fixedLines.add(String(i + 1));
  });
}

const out = [];
for (const line of readFileSync(scanFile, "utf8").split("\n")) {
  const m = line.match(/^([^:]+):(\d+):(.*)$/);
  if (!m) continue;
  const [, path, n, text] = m;
  const where = `${path}:${n}`;
  let loc;
  let kind;
  let body = text;
  const tr = path.match(/^src\/translations\/(en|ru|uk|de|cn)\.json$/);
  if (tr) {
    loc = tr[1];
    kind = "FAIL";
    const v = text.match(/^\s*"[^"]*"\s*:\s*"(.*)",?\s*$/);
    if (!v) continue;
    body = v[1];
  } else if (path === "CHANGELOG.md") {
    loc = "en";
    kind = "FAIL";
  } else if (/^docs\/xrayui\/(en\/[^/]+|index)\.md$/.test(path)) {
    loc = "en";
    kind = "NOTE";
  } else if (/^docs\/xrayui\/ru\/[^/]+\.md$/.test(path)) {
    loc = "ru";
    kind = "NOTE";
  } else {
    continue;
  }
  const p = body.match(PRONOUNS[loc]);
  if (p && !(loc === "en" && p[0] === "US")) {
    const why = loc === "de"
      ? `pronoun "${p[0]}": impersonal unless it is "it/they" (sentence-initial Sie) or a formal imperative ("Verwenden Sie")`
      : `pronoun "${p[0]}": user-facing text is impersonal`;
    out.push(`${loc === "de" ? "NOTE" : kind}\t${why}\t${where}:${text.trim().slice(0, 120)}`);
  }
  if (path.startsWith("docs/") || path === "CHANGELOG.md") {
    if (EMOJI.test(text)) out.push(`FAIL\temoji: none in docs, mermaid labels included\t${where}:${text.trim().slice(0, 120)}`);
  }
  if (path === "CHANGELOG.md" && fixedLines.has(n) && PROMISE.test(text)) {
    out.push(`NOTE\tFixed bullet states the remedy ("now", "no longer"): it describes only the problem\t${where}:${text.trim().slice(0, 120)}`);
  }
}
for (const line of out) console.log(line);
