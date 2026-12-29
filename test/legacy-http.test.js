import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "../legacy/app-side/http.js";

let calls;
function setup(values, handler) {
  calls = [];
  globalThis.settings = { settingsStorage: { getItem: (k) => values[k] } };
  globalThis.fetch = async (o) => {
    calls.push(o.url);
    return handler(o);
  };
}
const both = { localHAIP: "http://local:8123/", externalHAIP: "https://ext.example", HAToken: "t" };
const local = (o) => o.url.startsWith("http://local");

test("legacy: local 530 falls back to external", async () => {
  setup(both, (o) => (local(o) ? { status: 530 } : { status: 200, body: "x" }));
  assert.equal((await request("/api/states")).body, "x");
  assert.deepEqual(calls, ["http://local:8123/api/states", "https://ext.example/api/states"]);
});

test("legacy: both 530 reports HTTP 530", async () => {
  setup(both, () => ({ status: 530 }));
  await assert.rejects(() => request("/api/states"), /Connection error:\nError: HTTP 530/);
});

test("legacy: network error falls back", async () => {
  setup(both, (o) => {
    if (local(o)) throw new Error("ECONNREFUSED");
    return { status: 200 };
  });
  await request("/a");
  assert.equal(calls.length, 2);
});

test("legacy: 504 and 401 do not fall back", async () => {
  for (const status of [504, 401]) {
    setup(both, () => ({ status }));
    await assert.rejects(() => request("/a", { method: "POST" }), (e) => e.status === status);
    assert.equal(calls.length, 1);
  }
});

test("legacy: no addresses and external-only", async () => {
  setup({}, () => ({ status: 200 }));
  await assert.rejects(() => request("/a"), /No addresses/);
  setup({ externalHAIP: "https://e" }, () => ({ status: 200 }));
  await request("/a");
  assert.deepEqual(calls, ["https://e/a"]);
});

test("the three GATEWAY_STATUSES lists (legacy, side service, watch) are identical", async () => {
  const { GATEWAY_STATUSES: legacy } = await import("../legacy/app-side/http.js");
  const { GATEWAY_STATUSES: side } = await import("../app-side/http.js");
  const { GATEWAY_STATUSES: watch } = await import("../utils/direct-http.js");
  assert.deepEqual(legacy, side);
  assert.deepEqual(legacy, watch);
});

test("legacy: a service call lost in transport is not repeated; the next one tries the other URL first", async () => {
  setup(both, (o) => {
    if (local(o)) throw new Error("timeout");
    return { status: 200 };
  });
  const toggle = () => request("/api/services/light/toggle", { method: "POST" });
  await assert.rejects(toggle, /Connection error/);
  assert.equal(calls.length, 1);
  await toggle();
  assert.deepEqual(calls.slice(1), ["https://ext.example/api/services/light/toggle"]);
});
