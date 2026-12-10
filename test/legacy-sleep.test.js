// Legacy Sleep as Android page (API 1.0): config, status, start/stop through CALL_SERVICE, home entry.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { installHm, openLegacy, flush } from "./helpers/legacy.js";
import { saaCommand } from "../legacy/lib/sleep.js";
import { saaCommand as modernCommand } from "../utils/sleep.js";

const PAGE = "legacy/page/sleep/index.page.js";
const CFG = { saaNotifyService: "mobile_app_pixel", saaStatusEntity: "sensor.saa" };

let hm;
beforeEach(() => {
  hm = installHm();
});

const answer = (config, extra = {}) =>
  hm.respond({
    GET_CONFIG: { result: config },
    GET_ENTITY: { result: { key: "sensor.saa", title: "SaA", state: "tracking" } },
    CALL_SERVICE: { result: { ok: true } },
    ...extra,
  });
const button = (text) => hm.widgets.find((w) => w.type === "BUTTON" && w.props.text === text);
const sent = (m) => hm.requests.filter((r) => r.method === m);

test("legacy command is identical to the modern one", () => {
  assert.deepEqual(saaCommand("start"), modernCommand("start"));
  assert.throws(() => saaCommand("nope"), /Unknown/);
});

test("without a notify service the page asks for configuration", async () => {
  answer({ saaNotifyService: "", saaStatusEntity: "" });
  await openLegacy(PAGE);
  assert.ok(hm.findText("Set the Sleep as Android notify service"));
  assert.equal(sent("GET_ENTITY").length, 0);
});

test("shows the status and starts tracking through notify", async () => {
  answer(CFG);
  await openLegacy(PAGE);
  assert.ok(hm.findText("tracking"));
  hm.click(button("Start tracking"));
  await flush();
  const call = sent("CALL_SERVICE")[0];
  assert.equal(call.domain, "notify");
  assert.equal(call.service, "mobile_app_pixel");
  assert.deepEqual(call.data, saaCommand("start"));
  hm.tickTimers();
  await flush();
  assert.equal(sent("GET_ENTITY").length, 2, "status refreshed after the command");
});

test("stop needs two taps and the prompt resets on its timer", async () => {
  answer({ saaNotifyService: "svc", saaStatusEntity: "" });
  await openLegacy(PAGE);
  hm.click(button("Stop tracking"));
  assert.equal(sent("CALL_SERVICE").length, 0);
  hm.tickTimers();
  assert.ok(button("Stop tracking"), "prompt reset");
  hm.click(button("Stop tracking"));
  hm.click(button("Tap again to confirm"));
  await flush();
  assert.deepEqual(sent("CALL_SERVICE")[0].data, saaCommand("stop"));
});

test("STOP during a command says so and does not arm the prompt", async () => {
  answer(CFG);
  await openLegacy(PAGE);
  hm.click(button("Start tracking"));
  hm.click(button("Stop tracking"));
  assert.ok(hm.findText("Command in progress, tap Stop again shortly"));
  assert.ok(button("Stop tracking"), "prompt not armed while busy");
  await flush();
  assert.equal(sent("CALL_SERVICE").length, 1, "the STOP tap is not sent after START");
  assert.deepEqual(sent("CALL_SERVICE")[0].data, saaCommand("start"));
});

test("errors from config, status and command are shown", async () => {
  answer(CFG, { GET_ENTITY: new Error("no entity") });
  await openLegacy(PAGE);
  assert.ok(hm.findText("no entity"));
  hm.respond({ GET_CONFIG: { result: CFG }, GET_ENTITY: { result: null }, CALL_SERVICE: { error: "boom" } });
  hm.click(button("Start tracking"));
  await flush();
  assert.ok(hm.findText("boom"));

  hm = installHm();
  hm.respond({ GET_CONFIG: { error: "bad config" } });
  await openLegacy(PAGE);
  assert.ok(hm.findText("bad config"));
});

test("destroying the page stops its timers and ignores late answers", async () => {
  answer(CFG);
  const page = await openLegacy(PAGE);
  hm.click(button("Stop tracking"));
  page.onDestroy();
  assert.equal(hm.timers.size, 0);
  assert.equal(hm.widgets.length, 0);
});

test("leaving during the command does not redraw or leave timers", async () => {
  answer(CFG);
  const page = await openLegacy(PAGE);
  hm.click(button("Start tracking"));
  page.onDestroy();
  await flush();
  assert.equal(hm.widgets.length, 0);
  assert.equal(hm.timers.size, 0);
});

test("two quick commands leave no timer alive after destroy", async () => {
  answer(CFG);
  const page = await openLegacy(PAGE);
  hm.click(button("Start tracking"));
  hm.click(button("Start tracking"));
  await flush();
  page.onDestroy();
  assert.equal(hm.timers.size, 0);
  assert.equal(sent("CALL_SERVICE").length, 1, "the second tap is ignored while busy");
});

test("home shows the Sleep entry only when the service is configured", async () => {
  const home = "legacy/page/home/index.page.js";
  const base = { GET_UPDATE_SENSORS_STATE: { result: false }, GET_ENTITY_LIST: { result: [] } };
  hm.respond({ ...base, GET_CONFIG: { result: CFG } });
  let page = await openLegacy(home);
  assert.ok(hm.texts().includes("Sleep"));
  const open = hm.widgets.filter((w) => w.type === "BUTTON" && w.props.text === "Open");
  open.forEach((b) => hm.click(b));
  assert.ok(hm.routes.some((r) => r.type === "gotoPage" && r.file === "page/sleep/index.page"));
  page.onDestroy();

  hm = installHm();
  hm.respond({ ...base, GET_CONFIG: { result: { saaNotifyService: "" } } });
  page = await openLegacy(home);
  assert.equal(hm.texts().includes("Sleep"), false);
  page.onDestroy();

  hm = installHm();
  hm.respond(base); // GET_CONFIG fails: entry hidden, home still works
  page = await openLegacy(home);
  assert.equal(hm.texts().includes("Sleep"), false);
  page.onDestroy();
});

test("confirming stop redraws the prompt before the command answers", async () => {
  answer({ saaNotifyService: "svc", saaStatusEntity: "" });
  await openLegacy(PAGE);
  hm.click(button("Stop tracking"));
  hm.click(button("Tap again to confirm"));
  assert.ok(button("Stop tracking"), "prompt back to Stop while the command is in flight");
  assert.equal(button("Tap again to confirm"), undefined);
  await flush();
});

test("reopening after leaving mid-command works again", async () => {
  answer(CFG);
  const page = await openLegacy(PAGE);
  hm.click(button("Start tracking"));
  await flush();
  page.onDestroy();
  page.build();
  await flush();
  hm.click(button("Start tracking"));
  await flush();
  assert.equal(sent("CALL_SERVICE").length, 2);
});
