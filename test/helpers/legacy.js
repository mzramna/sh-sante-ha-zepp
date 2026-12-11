// Test harness for the Zepp OS 1.0 tree in legacy/: installs the global hm* APIs those
// pages use (hmUI, hmApp, hmFS, hmBle, hmSetting, hmSensor, timer, DeviceRuntimeCore)
// and a fake messageBuilder, so legacy pages and controls run in Node.
//
//   const hm = installHm();                 // fresh state; call at the start of each test
//   hm.respond({ GET_ENTITY: (p) => ... }); // answers messageBuilder.request({ method, ... })
//   const page = await openLegacy("legacy/page/light/index.page.js", param);
//
// Digital crown and gesture follow the 1.0 docs: ONE listener each; registering while one is
// active is ignored ("multiple registrations cause the last registered event to fail").
import { flush } from "./watch.js";

export { flush };

let imports = 0;
const cache = new Map();

// Pages capture this at import time (`const { messageBuilder } = getApp()._options.globalData`), and
// imports are cached across tests, so it is one stable object that delegates to the current hm.
const messageBuilder = {
  request: (payload) => {
    const hm = globalThis.__hm;
    hm.requests.push(payload);
    return Promise.resolve().then(() => hm.responder(payload));
  },
  on() {},
  off() {},
  buf2Json: (x) => x,
  call() {},
};

export function installHm({ width = 480, height = 480, bleConnected = true } = {}) {
  const hm = {
    widgets: [],
    deleted: [],
    cancelled: [], // alarmCancel ids
    routes: [], // { type: "gotoPage" | "gotoHome" | "goBack", ... }
    storage: new Map(), // SysPro*
    requests: [], // messageBuilder.request payloads
    timers: new Map(),
    spin: null, // registered crown callback (single slot)
    gesture: null, // registered gesture callback (single slot)
    ignoredRegistrations: 0, // how many register* calls were dropped because a listener was active
    ble: bleConnected,
    responder: async () => {
      throw new Error("no responder set");
    },
    respond(map) {
      hm.responder = async (payload) => {
        const handler = map[payload.method];
        if (handler === undefined) throw new Error(`unexpected request ${payload.method}`);
        const v = typeof handler === "function" ? await handler(payload) : handler;
        if (v instanceof Error) throw v;
        return v;
      };
    },
    // Crown turn: degree > 0 is counter-clockwise, < 0 clockwise (1.0 docs). Returns the callback result.
    spinTurn(degree, key = "HOME") {
      return hm.spin ? hm.spin(key, degree) : undefined;
    },
    // Swipe: "LEFT" | "RIGHT" | "UP" | "DOWN". Returns true when the page consumed it.
    swipe(direction) {
      return hm.gesture ? hm.gesture(hmApp.gesture[direction]) === true : false;
    },
    texts: () => hm.widgets.filter((w) => w.props.text !== undefined).map((w) => String(w.props.text)),
    findText: (needle) => hm.widgets.find((w) => w.props.text !== undefined && String(w.props.text).includes(needle)),
    click(w) {
      (w.listeners.CLICK_UP || []).forEach((cb) => cb({ x: w.props.x, y: w.props.y }));
      if (w.props.click_func) w.props.click_func(w);
    },
  };

  const names = (list) => Object.fromEntries(list.map((n) => [n, n]));
  const widget = names(["TEXT", "BUTTON", "FILL_RECT", "STROKE_RECT", "IMG", "ARC", "IMG_ANIM", "SLIDE_SWITCH", "SCROLL_LIST", "CIRCLE", "TEXT_IMG"]);
  const hmUI = {
    widget,
    align: names(["LEFT", "RIGHT", "CENTER_H", "CENTER_V", "TOP", "BOTTOM"]),
    prop: names(["MORE", "TEXT", "X", "Y", "W", "H", "UPDATE_DATA", "VISIBLE"]),
    event: names(["CLICK_UP", "CLICK_DOWN", "MOVE", "SELECT"]),
    anim_status: { START: 1, STOP: 2, PAUSE: 3, RESUME: 4 },
    createWidget(type, props = {}) {
      if (!widget[type]) throw new Error(`unknown widget type ${type}`);
      const w = {
        type,
        props: { ...props },
        listeners: {},
        setProperty(p, v) {
          if (p === hmUI.prop.MORE) Object.assign(w.props, v);
          else if (p === hmUI.prop.TEXT) w.props.text = v;
          else w.props[p] = v;
        },
        getProperty: (p) => w.props[p],
        addEventListener(ev, cb) {
          (w.listeners[ev] = w.listeners[ev] || []).push(cb);
        },
        setEnable() {},
      };
      hm.widgets.push(w);
      return w;
    },
    deleteWidget(w) {
      const i = hm.widgets.indexOf(w);
      if (i === -1) throw new Error("deleteWidget on a widget that is not alive");
      hm.widgets.splice(i, 1);
      hm.deleted.push(w);
    },
    redraw() {},
    setLayerScrolling: () => true,
    setStatusBarVisible() {},
  };

  const hmApp = {
    gesture: { UP: 1, DOWN: 2, LEFT: 3, RIGHT: 4 },
    gotoPage: (o) => hm.routes.push({ type: "gotoPage", ...o }),
    gotoHome: () => hm.routes.push({ type: "gotoHome" }),
    goBack: () => hm.routes.push({ type: "goBack" }),
    registerGestureEvent(cb) {
      if (hm.gesture) hm.ignoredRegistrations++;
      else hm.gesture = cb;
    },
    unregisterGestureEvent() {
      hm.gesture = null;
    },
    registerSpinEvent(cb) {
      if (hm.spin) hm.ignoredRegistrations++;
      else hm.spin = cb;
    },
    unregisterSpinEvent() {
      hm.spin = null;
    },
    alarmNew: () => 1,
    alarmCancel: (id) => hm.cancelled.push(id),
    setScreenKeep() {},
  };

  const hmFS = {
    SysProGetChars: (k) => hm.storage.get(k) ?? "",
    SysProSetChars: (k, v) => hm.storage.set(k, v),
    SysProGetBool: (k) => hm.storage.get(k) ?? false,
    SysProSetBool: (k, v) => hm.storage.set(k, v),
    SysProGetInt64: (k) => hm.storage.get(k) ?? 0,
    SysProSetInt64: (k, v) => hm.storage.set(k, v),
  };

  let timerId = 0;
  const timer = {
    createTimer(delay, period, cb, arg) {
      const id = ++timerId;
      hm.timers.set(id, { delay, period, cb, arg });
      return id;
    },
    stopTimer: (id) => hm.timers.delete(id),
  };
  // Runs every live timer once, like a due tick.
  hm.tickTimers = () => [...hm.timers.values()].forEach((t) => t.cb(t.arg));

  const logger = { debug() {}, info() {}, log() {}, warn() {}, error() {}, getLogger: () => logger };
  Object.assign(globalThis, {
    hmUI,
    hmApp,
    hmFS,
    hmBle: { connectStatus: () => hm.ble },
    hmSetting: { getDeviceInfo: () => ({ width, height, deviceName: "Test Watch" }), getUserData: () => ({ nickName: "Tester" }) },
    hmSensor: { id: {}, createSensor: () => ({}) },
    timer,
    DeviceRuntimeCore: { HmLogger: logger, HmUtils: { getLanguage: () => "en-US" } },
  });
  const app = { _options: { globalData: { messageBuilder, appId: 391257 } } };
  globalThis.getApp = () => app;
  globalThis.__hm = hm;
  return hm;
}

// Imports a legacy page once per process (so V8 coverage merges) and returns a fresh copy of
// its Page() definition with its own state, after onInit(param) and build().
export async function openLegacy(path, param) {
  let def = cache.get(path);
  if (!def) {
    globalThis.__zepp.page = null;
    await import(new URL(`../../${path}?v=${++imports}`, import.meta.url).href);
    def = globalThis.__zepp.page;
    if (!def) throw new Error(`${path} did not register a Page`);
    cache.set(path, def);
  }
  const page = { ...def, state: structuredClone(def.state || {}) };
  if (page.onInit) page.onInit(param === undefined ? undefined : typeof param === "string" ? param : JSON.stringify(param));
  if (page.build) page.build();
  await flush();
  return page;
}
