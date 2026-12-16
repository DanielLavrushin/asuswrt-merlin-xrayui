import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const [dir, scanFile] = process.argv.slice(2);
if (!dir) {
  console.error("usage: node i18n.mjs <src/translations> [added-lines]");
  process.exit(2);
}

const FULL = ["en", "ru", "uk", "cn"];
const PARTIAL = ["de"];
const out = [];
const fail = (msg) => out.push(`FAIL\t${msg}`);
const note = (msg) => out.push(`NOTE\t${msg}`);

const flatten = (node, prefix, acc) => {
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object") flatten(value, path, acc);
    else acc.set(path, value);
  }
  return acc;
};

const locales = {};
for (const loc of [...FULL, ...PARTIAL]) {
  const file = join(dir, `${loc}.json`);
  if (!existsSync(file)) {
    fail(`${file} is missing`);
    continue;
  }
  try {
    locales[loc] = flatten(JSON.parse(readFileSync(file, "utf8")), "", new Map());
  } catch (e) {
    fail(`${file} is not valid JSON: ${e.message}`);
  }
}
const en = locales.en;
if (!en) {
  for (const line of out) console.log(line);
  process.exit(1);
}

const placeholders = (s) =>
  JSON.stringify([...String(s).matchAll(/\{\s*([A-Za-z_]\w*|\d+)\s*\}/g)].map((m) => m[1]).sort());

const syntax = (s) => {
  const v = String(s).replace(/\{\s*'[^']*'\s*\}/g, "");
  const problems = [];
  if (v.includes("@")) problems.push("unescaped @ (vue-i18n reads it as a linked message and throws; write {'@'})");
  if (v.includes("|")) problems.push("unescaped | (vue-i18n reads it as a plural separator and shows only the first part; write {'|'})");
  const bad = v.replace(/\{\s*([A-Za-z_]\w*|\d+)\s*\}/g, "");
  if (/[{}]/.test(bad)) problems.push("a { } that is not a {name} or {0} placeholder (vue-i18n throws; write {'{'} and {'}'})");
  return problems;
};

for (const loc of Object.keys(locales)) {
  const msgs = locales[loc];
  for (const [key, value] of msgs) {
    if (typeof value !== "string") {
      fail(`${loc}: ${key} is ${value === null ? "null" : typeof value}, not a string`);
      continue;
    }
    for (const p of syntax(value)) fail(`${loc}: ${key}: ${p}`);
    if (loc !== "en" && en.has(key) && placeholders(value) !== placeholders(en.get(key))) {
      fail(`${loc}: ${key} has placeholders ${placeholders(value)}, en has ${placeholders(en.get(key))}`);
    }
  }
}

for (const loc of FULL.slice(1)) {
  const msgs = locales[loc];
  if (!msgs) continue;
  for (const key of en.keys()) if (!msgs.has(key)) fail(`${loc}: missing ${key}`);
  for (const key of msgs.keys()) if (!en.has(key)) fail(`${loc}: ${key} is not in en`);
}
for (const loc of PARTIAL) {
  const msgs = locales[loc];
  if (!msgs) continue;
  for (const key of msgs.keys()) if (!en.has(key)) note(`${loc}: ${key} is not in en (orphan; de may lack keys, but not add them)`);
}

if (scanFile && existsSync(scanFile)) {
  const ref = /(?:^|[^\w$.]|\bglobal\.)\$?tm?\(\s*(['"])([\w.-]+)\1\s*[,)]/g;
  for (const line of readFileSync(scanFile, "utf8").split("\n")) {
    const m = line.match(/^(src\/[^:]+\.(?:vue|ts)):(\d+):(.*)$/);
    if (!m || m[1].endsWith(".spec.ts")) continue;
    for (const r of m[3].matchAll(ref)) {
      if (!en.has(r[2])) fail(`${m[1]}:${m[2]}: t('${r[2]}') has no key in en.json`);
    }
  }
}

for (const line of out) console.log(line);
process.exit(out.some((l) => l.startsWith("FAIL")) ? 1 : 0);
