// Catalogues of the legacy settings page (legacy/setting/i18n/*.po): every language covers the same keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const DIR = new URL("../legacy/setting/", import.meta.url);
const I18N = new URL("i18n/", DIR);
const PAIR = /^msgid "([^"]*)"\nmsgstr "([^"]*)"/gm;

const langs = readdirSync(I18N)
  .filter((f) => f.endsWith(".po"))
  .map((f) => f.slice(0, -3))
  .sort();

function parse(lang) {
  const po = readFileSync(new URL(`${lang}.po`, I18N), "utf8");
  const pairs = [...po.matchAll(PAIR)].map((m) => [m[1], m[2]]);
  return { po, pairs, map: new Map(pairs) };
}

const catalogues = new Map(langs.map((lang) => [lang, parse(lang)]));
const union = new Set([...catalogues.values()].flatMap((c) => c.pairs.map(([k]) => k)));

test("there are ten catalogues", () => {
  assert.equal(langs.length, 10, `found: ${langs.join(", ")}`);
});

test("every msgid line is part of a msgid/msgstr pair", () => {
  for (const [lang, { po, pairs }] of catalogues) {
    const msgidLines = po.split("\n").filter((l) => l.startsWith("msgid ")).length;
    assert.equal(msgidLines, pairs.length, `${lang}: msgid lines vs pairs`);
  }
});

test("no msgid is duplicated within a catalogue", () => {
  for (const [lang, { pairs }] of catalogues) {
    const seen = new Set();
    const dups = [];
    for (const [k] of pairs) {
      if (seen.has(k)) dups.push(k);
      seen.add(k);
    }
    assert.deepEqual(dups, [], `${lang}: duplicated msgid`);
  }
});

test("every language has every msgid of the union", () => {
  assert.ok(union.size >= 20, `only ${union.size} msgids in the union`);
  for (const [lang, { map }] of catalogues) {
    const missing = [...union].filter((k) => !map.has(k));
    assert.deepEqual(missing, [], `${lang}: no msgid for`);
  }
});

test("no msgstr is empty", () => {
  for (const [lang, { pairs }] of catalogues) {
    const empty = pairs.filter(([, v]) => v.trim() === "").map(([k]) => k);
    assert.deepEqual(empty, [], `${lang}: empty msgstr for`);
  }
});

test("every gettext key of the settings page exists in every catalogue", () => {
  const src = readFileSync(new URL("index.js", DIR), "utf8");
  const keys = new Set([...src.matchAll(/gettext\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]));
  // The tab and type-filter tables pass their labels to gettext(label): ["access", "Access"] pairs.
  for (const m of src.matchAll(/\["\w+", "(\w+)"\]/g)) keys.add(m[1]);
  assert.ok(keys.size >= 20, `only ${keys.size} keys found`);

  for (const [lang, { map }] of catalogues) {
    const missing = [...keys].filter((k) => !map.has(k));
    assert.deepEqual(missing, [], `${lang}: no msgid for`);
  }
});
