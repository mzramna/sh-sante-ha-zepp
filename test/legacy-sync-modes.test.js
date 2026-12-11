// Sensor sync modes of the legacy (API 1.0) tree: lib/zepp2hass copy, lib/mobile-app, the phone side
// (SYNC_SENSORS) and the watch page that collects the readings.
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { flush } from "./helpers/watch.js";
import { installSettings, installFetch } from "./helpers/phone.js";
import { installHm, openLegacy } from "./helpers/legacy.js";
import { buildPayload, SENSOR_DEFS } from "../legacy/lib/zepp2hass.js";
import { buildPayload as modernBuild } from "../shared/zepp2hass.js";
import { createMobileApp, sensorMode } from "../legacy/lib/mobile-app.js";
import { syncLines } from "../legacy/setting/logic.js";

const BASE = "https://ha.local";
const HOOK = `${BASE}/api/webhook/wh1`;
const body = (call) => JSON.parse(call.body);
const REG = JSON.stringify({ device_id: "d", webhook_id: "wh1" });
const PAYLOAD = { record_time: "2026-01-01T00:00:00.000Z", battery: { current: 80, is_charging: true }, steps: { current: 1200 }, is_wearing: 0, blood_oxygen: { few_hours: [{ spo2: 96 }] } };

test("legacy/lib/zepp2hass.js is the shared module, only the header differs", () => {
  const strip = (s) => s.replace(/^\/\/ Copied from[^\n]*\n/, "");
  assert.equal(strip(readFileSync("legacy/lib/zepp2hass.js", "utf8")), readFileSync("shared/zepp2hass.js", "utf8"));
  const r = { time: 1, battery: { level: 5 }, steps: { current: 2 } };
  assert.deepEqual(buildPayload(r), modernBuild(r));
});

test("sensorMode: the new key wins, the old toggle means rest", () => {
  assert.equal(sensorMode("zepp2hass", "true"), "zepp2hass");
  assert.equal(sensorMode(null, "true"), "rest");
  assert.equal(sensorMode("", "false"), "none");
  assert.equal(sensorMode(null, null), "none");
});

test("syncLines shows registration status and last sync together, never throws", () => {
  const ok = JSON.stringify({ ok: true, message: "Registered" });
  assert.deepEqual(syncLines(null, ok), ["RegisteredHA"]);
  assert.deepEqual(syncLines(null, ok, (k) => "T:" + k), ["T:RegisteredHA"]);
  assert.deepEqual(syncLines(JSON.stringify({ ok: false, error: "HTTP 500" }), ok), ["RegisteredHA", "HTTP 500"]);
  assert.deepEqual(syncLines(JSON.stringify({ ok: false }), null), ["Error"]);
  assert.match(syncLines(JSON.stringify({ ok: true, time: 0 }), "{}")[0], /^OK /);
  assert.deepEqual(syncLines("bad", "bad"), []);
  assert.deepEqual(syncLines(null, JSON.stringify({ ok: false, message: "boom" })), ["boom"]);
  // Registration saved, but a sensor step failed: the error shows; a clean "Registered" stays on the button row.
  const failed = JSON.stringify({ ok: false, message: "register_sensor failed" });
  const gone = JSON.stringify({ ok: false, message: "removed" });
  assert.deepEqual(syncLines(JSON.stringify({ ok: false, error: "removed" }), gone), ["removed"]);
  assert.deepEqual(syncLines(null, failed, undefined, true), ["register_sensor failed"]);
  assert.deepEqual(syncLines(null, ok, undefined, true), []);
});

function fakeIo(over = {}) {
  const posts = [];
  const io = {
    posts,
    reg: { webhook_id: "wh1", remote_ui_url: "https://nabu/", cloudhook_url: "https://hook" },
    cleared: 0,
    saved: null,
    post: async (url, b) => (posts.push([url, b]), {}),
    ha: async () => ({ webhook_id: "new", secret: "s" }),
    urls: () => [BASE],
    load() { return io.reg; },
    save(r) { io.saved = r; io.reg = r; },
    clear() { io.cleared++; io.reg = null; },
    ...over,
  };
  return io;
}

test("mobile-app register stores the registration and registers every sensor", async () => {
  const io = fakeIo({ reg: null });
  await createMobileApp(io).register();
  assert.equal(io.saved.webhook_id, "new");
  assert.ok(io.saved.device_id);
  const types = io.posts.filter(([, b]) => b.type === "register_sensor");
  assert.equal(types.length, SENSOR_DEFS.length);
  assert.equal(io.posts[0][0], `${BASE}/api/webhook/new`);
  const bin = types.find(([, b]) => b.data.unique_id === "is_charging")[1].data;
  assert.equal(bin.state, false);
  assert.equal("unit_of_measurement" in bin, false);
  // re-registering keeps the device id
  const id = io.saved.device_id;
  await createMobileApp(io).register();
  assert.equal(io.saved.device_id, id);
  await assert.rejects(createMobileApp(fakeIo({ ha: async () => ({}) })).register(), /Unexpected response/);
});

test("mobile-app webhook: URL order, network fallback, HTTP error, 410 and missing setup", async () => {
  const io = fakeIo({
    post: async (url) => {
      if (url === "https://hook") throw new Error("down");
      if (url.startsWith("https://nabu")) throw new Error("down too");
      return { ok: url };
    },
  });
  assert.deepEqual(await createMobileApp(io).webhook("t", {}), { ok: HOOK });
  const all = fakeIo({ post: async () => { throw new Error("offline"); } });
  await assert.rejects(createMobileApp(all).webhook("t", {}), /Connection error: offline/);
  const http = fakeIo({ post: async () => { throw Object.assign(new Error("HTTP 500"), { status: 500 }); } });
  await assert.rejects(createMobileApp(http).webhook("t", {}), /HTTP 500/);
  const gone = fakeIo({ post: async () => { throw Object.assign(new Error("HTTP 410"), { status: 410 }); } });
  await assert.rejects(createMobileApp(gone).webhook("t", {}), /removed this watch/);
  assert.equal(gone.cleared, 1);
  await assert.rejects(createMobileApp(fakeIo({ reg: null })).webhook("t", {}), /Not registered/);
  await assert.rejects(createMobileApp(fakeIo({ reg: { webhook_id: "w" }, urls: () => [] })).webhook("t", {}), /address not set/);
});

test("mobile-app updateSensors sends resolved values and re-registers not_registered ones", async () => {
  let n = 0;
  const io = fakeIo({
    reg: { webhook_id: "wh1" },
    post: async (url, b) => {
      io.posts.push([url, b]);
      if (b.type === "update_sensor_states" && n++ === 0) return { steps: { error: { code: "not_registered" } }, battery: { success: true } };
      return {};
    },
  });
  await createMobileApp(io).updateSensors(PAYLOAD);
  const first = io.posts[0][1];
  assert.deepEqual(first.data.map((s) => s.unique_id).sort(), ["battery", "blood_oxygen", "is_charging", "is_wearing", "record_time", "steps"]);
  assert.equal(first.data.find((s) => s.unique_id === "blood_oxygen").state, 96);
  assert.equal(first.data.find((s) => s.unique_id === "is_wearing").state, false);
  assert.equal(io.posts[1][1].type, "register_sensor");
  assert.deepEqual(io.posts[2][1].data.map((s) => s.unique_id), ["steps"]);
  // nothing missing: a single call
  io.posts.length = 0;
  n = 1;
  await createMobileApp(io).updateSensors(PAYLOAD);
  assert.equal(io.posts.length, 1);
});

// ---- phone side ----
let onRequest;
let storage;
let firstSettings;
before(async () => {
  const noop = () => {};
  globalThis.DeviceRuntimeCore = { HmLogger: { getLogger: () => ({ log: noop, debug: noop, info: noop, warn: noop, error: noop, connect: noop }) } };
  const { MessageBuilder } = await import("../legacy/shared/message.js");
  MessageBuilder.prototype.listen = noop;
  MessageBuilder.prototype.on = function (type, cb) {
    if (type === "request") onRequest = cb;
  };
  MessageBuilder.prototype.buf2Json = (p) => p;
  installSettings({ localHAIP: BASE, HAToken: "token" });
  firstSettings = globalThis.settings;
  storage = firstSettings.settingsStorage;
  const { load } = await import("./helpers/watch.js");
  (await load("legacy/app-side/index.js", "side")).onInit();
});

const setup = (initial) => {
  installSettings({ localHAIP: BASE, HAToken: "TOKEN-SECRET-1234", ...initial });
};
async function call(payload, routes) {
  const calls = installFetch(routes);
  const replies = [];
  onRequest({ request: { payload }, response: (r) => replies.push(r) });
  await flush();
  return { replies, calls };
}
const saved = (key) => JSON.parse(globalThis.settings.settingsStorage.getItem(key));
const ok = (b = {}) => ({ status: 200, body: JSON.stringify(b) });

beforeEach(() => setup({}));

test("GET_UPDATE_SENSORS_STATE: any mode but none is on; the old toggle migrates to rest", async () => {
  const state = async (initial) => (setup(initial), (await call({ method: "GET_UPDATE_SENSORS_STATE" })).replies[0].data.result);
  assert.equal(await state({}), false);
  assert.equal(await state({ updateSensorsBool: "true" }), true);
  assert.equal(await state({ updateSensorsBool: "true", sensorMode: "none" }), false);
  assert.equal(await state({ sensorMode: "zepp2hass" }), true);
});

test("SYNC_SENSORS in none mode is disabled and sends nothing", async () => {
  const { replies, calls } = await call({ method: "SYNC_SENSORS", payload: PAYLOAD });
  assert.deepEqual(replies[0].data.result, { disabled: true });
  assert.equal(calls.length, 0);
});

test("SYNC_SENSORS in rest mode (also by migration) tells the watch to use UPDATE_SENSORS", async () => {
  setup({ updateSensorsBool: "true" });
  const { replies, calls } = await call({ method: "SYNC_SENSORS", payload: PAYLOAD });
  assert.deepEqual(replies[0].data.result, { mode: "rest" });
  assert.equal(calls.length, 0);
});

test("SYNC_SENSORS in zepp2hass mode posts the payload as is and saves lastSync", async () => {
  setup({ sensorMode: "zepp2hass", zepp2hassUrl: " https://z.example/hook " });
  const { replies, calls } = await call({ method: "SYNC_SENSORS", payload: PAYLOAD }, [["https://z.example/hook", ok({ status: "ok" })]]);
  assert.deepEqual(replies[0].data.result, { mode: "zepp2hass" });
  assert.deepEqual(body(calls[0]), PAYLOAD);
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.equal(saved("lastSync").ok, true);
});

test("zepp2hass errors (no URL, bad answer, HTTP 500, bad payload) reach the watch and lastSync", async () => {
  setup({ sensorMode: "zepp2hass" });
  let r = await call({ method: "SYNC_SENSORS", payload: PAYLOAD });
  assert.match(r.replies[0].data.error, /URL not set/);
  setup({ sensorMode: "zepp2hass", zepp2hassUrl: "https://z/h" });
  r = await call({ method: "SYNC_SENSORS", payload: PAYLOAD }, [["https://z/h", ok({ status: "nope" })]]);
  assert.match(r.replies[0].data.error, /Unexpected response/);
  r = await call({ method: "SYNC_SENSORS", payload: PAYLOAD }, [["https://z/h", { status: 500, body: "" }]]);
  assert.equal(r.replies[0].data.error, "HTTP 500");
  assert.deepEqual([saved("lastSync").ok, saved("lastSync").error], [false, "HTTP 500"]);
  assert.equal(JSON.stringify(saved("lastSync")).includes("SECRET"), false);
  r = await call({ method: "SYNC_SENSORS" });
  assert.match(r.replies[0].data.error, /No sensor payload/);
});

test("SYNC_SENSORS in mobile_app mode pushes update_sensor_states to the webhook", async () => {
  setup({ sensorMode: "mobile_app", mobileApp: REG });
  const { replies, calls } = await call({ method: "SYNC_SENSORS", payload: PAYLOAD }, [[HOOK, ok({})]]);
  assert.deepEqual(replies[0].data.result, { mode: "mobile_app" });
  assert.equal(body(calls[0]).type, "update_sensor_states");
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.equal(saved("lastSync").ok, true);
});

test("410 from the webhook drops the registration and its Registered status together", async () => {
  setup({ sensorMode: "mobile_app", mobileApp: REG, status: JSON.stringify({ ok: true, message: "Registered" }) });
  const { replies } = await call({ method: "SYNC_SENSORS", payload: PAYLOAD }, [[HOOK, { status: 410, body: "" }]]);
  assert.match(replies[0].data.error, /removed this watch/);
  assert.equal(saved("mobileApp"), null);
  assert.equal(saved("status").ok, false);
  assert.equal(syncLines(JSON.stringify(saved("lastSync")), JSON.stringify(saved("status"))).includes("RegisteredHA"), false);
});

test("mobile_app without a registration saves the error in lastSync", async () => {
  setup({ sensorMode: "mobile_app" });
  const { replies } = await call({ method: "SYNC_SENSORS", payload: PAYLOAD });
  assert.match(replies[0].data.error, /Not registered/);
  assert.equal(saved("lastSync").ok, false);
});

// The change listener lives on the storage the side service saw in onInit(), so these tests use that one.
async function registerWith(values, routes) {
  globalThis.settings = firstSettings;
  storage.clear();
  for (const [k, v] of Object.entries(values)) storage.setItem(k, v);
  const calls = installFetch(routes);
  storage.setItem("mobileAppRegisterRequest", "1");
  await flush();
  await flush();
  return calls;
}

test("mobileAppRegisterRequest registers with the token and saves a status without the token", async () => {
  const calls = await registerWith({ localHAIP: BASE, HAToken: "TOKEN-SECRET-1234" }, [
    [`${BASE}/api/mobile_app/registrations`, ok({ webhook_id: "wh9", secret: "s" })],
    [`${BASE}/api/webhook/wh9`, ok({})],
  ]);
  assert.equal(calls[0].headers.Authorization, "Bearer TOKEN-SECRET-1234");
  assert.equal(calls.length, 1 + SENSOR_DEFS.length);
  assert.equal(saved("mobileApp").webhook_id, "wh9");
  assert.deepEqual(saved("status"), { ok: true, message: "Registered" });
  assert.equal(storage.getItem("status").includes("SECRET"), false);
});

test("registration failures (HTTP error, no token, no address) go to status", async () => {
  await registerWith({ localHAIP: BASE, HAToken: "t" }, [[`${BASE}/api/mobile_app/registrations`, { status: 401, body: "" }]]);
  assert.deepEqual(saved("status"), { ok: false, message: "HTTP 401" });
  await registerWith({ localHAIP: BASE }, []);
  assert.match(saved("status").message, /token not set/);
  await registerWith({ HAToken: "t" }, []);
  assert.match(saved("status").message, /address not set/);
  // local address down, external answers
  await registerWith({ localHAIP: BASE, externalHAIP: "https://ext", HAToken: "t" }, [
    [BASE, new Error("unreachable")],
    ["https://ext/api/mobile_app/registrations", ok({})],
  ]);
  assert.match(saved("status").message, /Unexpected response/);
  await registerWith({ localHAIP: BASE, HAToken: "t" }, [[BASE, new Error("unreachable")]]);
  assert.match(saved("status").message, /Connection error: unreachable/);
});

test("registration: a gateway status (530) on the local URL falls through to the external one", async () => {
  await registerWith({ localHAIP: BASE, externalHAIP: "https://ext", HAToken: "t" }, [
    [`${BASE}/api/mobile_app/registrations`, { status: 530, body: "" }],
    ["https://ext/api/mobile_app/registrations", ok({ webhook_id: "wh8", secret: "s" })],
    ["https://ext/api/webhook/wh8", ok({})],
  ]);
  assert.equal(saved("mobileApp").webhook_id, "wh8");
  assert.deepEqual(saved("status"), { ok: true, message: "Registered" });
});

test("hmSensor readings become the modern payload and rest falls back to UPDATE_SENSORS", async () => {
  const hm = installHm();
  const sensor = {
    hour: 1, minute: 2, month: 3, day: 4, year: 2026, current: 5, target: 10, last: 70, today: [0, 90, 120, 80], dailypai: 3, totalpai: 40,
    updateInfo() {}, start() {}, stop() {},
    getBasicInfo: () => ({ score: 80, startTime: 1, endTime: 2, deepMin: 30 }),
    getTotalTime: () => 400, getSleepStageData: () => [], getSleepHrData: () => [],
  };
  globalThis.hmSensor = { id: new Proxy({}, { get: (_, k) => k }), createSensor: () => sensor };
  globalThis.hmSetting = { getDeviceInfo: () => ({ deviceName: "Test Watch", deviceSource: 7, width: 1, height: 2 }), getUserData: () => ({ nickName: "Tester", age: 30, height: 180, weight: 70, gender: 1 }) };
  hm.respond({
    SYNC_SENSORS: ({ payload }) => ({ result: { mode: "zepp2hass" }, payload }),
  });
  await openLegacy("legacy/page/sensors_update/index.page.js");
  const sent = hm.requests.find((r) => r.method === "SYNC_SENSORS").payload;
  assert.deepEqual([sent.battery.current, sent.steps, sent.heart_rate.summary.maximum.hr_value, sent.sleep.info.deepTime, sent.pai.week, sent.is_wearing, sent.user.nickName, sent.device.deviceName], [5, { current: 5, target: 10 }, 120, 30, 40, undefined, "Tester", "Test Watch"]);
  assert.deepEqual([sent.user.age, sent.user.height, sent.user.weight, sent.user.gender, sent.device.deviceSource], [30, 180, 70, 1, 7]);
  assert.ok(hm.routes.some((r) => r.type === "gotoHome"));
  assert.equal(hm.requests.some((r) => r.method === "UPDATE_SENSORS"), false);

  const rest = installHm();
  globalThis.hmSensor = { id: new Proxy({}, { get: (_, k) => k }), createSensor: () => sensor };
  rest.respond({ SYNC_SENSORS: { result: { mode: "rest" } }, UPDATE_SENSORS: { result: [] } });
  await openLegacy("legacy/page/sensors_update/index.page.js");
  assert.equal(rest.requests.filter((r) => r.method === "UPDATE_SENSORS").length, 10);

  const off = installHm();
  globalThis.hmSensor = { id: new Proxy({}, { get: (_, k) => k }), createSensor: () => sensor };
  off.respond({ SYNC_SENSORS: { result: { disabled: true } } });
  await openLegacy("legacy/page/sensors_update/index.page.js");
  assert.ok(off.routes.some((r) => r.type === "gotoHome"));
  assert.ok(off.cancelled.length >= 1);
  assert.ok([...off.storage.values()].includes(false));

  const broken = installHm();
  globalThis.hmSensor = { id: new Proxy({}, { get: (_, k) => k }), createSensor: (id) => { if (id === "VIBRATE" || id === "TIME") return sensor; throw new Error("no sensor"); } };
  broken.respond({ SYNC_SENSORS: { result: { mode: "zepp2hass" } } });
  await openLegacy("legacy/page/sensors_update/index.page.js");
  assert.equal(broken.requests.filter((r) => r.method === "SYNC_SENSORS").length, 1);

  const bad = installHm();
  globalThis.hmSensor = { id: new Proxy({}, { get: (_, k) => k }), createSensor: () => sensor };
  bad.respond({ SYNC_SENSORS: { error: "HTTP 500" } });
  await openLegacy("legacy/page/sensors_update/index.page.js");
  assert.ok(bad.texts().some((t) => t.includes("HTTP 500")));
  const thrown = installHm();
  globalThis.hmSensor = { id: new Proxy({}, { get: (_, k) => k }), createSensor: () => sensor };
  thrown.respond({ SYNC_SENSORS: new Error("ble") });
  await openLegacy("legacy/page/sensors_update/index.page.js");
  assert.equal(thrown.routes.length, 0);
});

test("non-JSON 200 answers and a corrupt mobileApp setting are handled", async () => {
  setup({ sensorMode: "zepp2hass", zepp2hassUrl: "https://z/h" });
  let r = await call({ method: "SYNC_SENSORS", payload: PAYLOAD }, [["https://z/h", { status: 200, body: "<html>" }]]);
  assert.match(r.replies[0].data.error, /Unexpected response/);
  setup({ sensorMode: "mobile_app", mobileApp: "{not json" });
  r = await call({ method: "SYNC_SENSORS", payload: PAYLOAD });
  assert.ok(r.replies[0].data.error);
});

test("mobile-app webhook: a gateway status (530) tries the next URL", async () => {
  const io = fakeIo({
    post: async (url) => {
      if (url === "https://hook") throw Object.assign(new Error("HTTP 530"), { status: 530 });
      return { ok: url };
    },
  });
  const urls = [];
  const post = io.post;
  io.post = async (url, ...a) => (urls.push(url), post(url, ...a));
  const r = await createMobileApp(io).webhook("t", {});
  assert.equal(urls.length, 2);
  assert.equal(r.ok, urls[1]);
});
