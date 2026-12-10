// The Connection setting and the watch error messages exist in every language file.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CONNECTION_LABELS } from "../setting/logic.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const ids = (dir) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith(".po")).map((f) => [f, fs.readFileSync(path.join(ROOT, dir, f), "utf8")]);

test("every settings .po has the Connection strings", () => {
  const msgids = ["Connection", "Requests to Home Assistant go through", ...Object.values(CONNECTION_LABELS)];
  const files = ids("setting/i18n");
  assert.equal(files.length, 10);
  for (const [f, po] of files) for (const id of msgids) assert.ok(po.includes(`msgid "${id}"\n`), `${f} lacks "${id}"`);
});

test("every watch .po has the conn_* keys", () => {
  for (const [f, po] of ids("page/i18n")) {
    for (const k of ["conn_watch_no_wifi", "conn_no_credentials", "conn_needs_phone"]) assert.ok(po.includes(`msgid "${k}"`), `${f} lacks ${k}`);
  }
});
