import { t, extendLocale } from "../../lib/i18n";
import { categorizeEnergy } from "../../lib/energy";
import { crownAccumulate } from "../../lib/crown";

const { messageBuilder } = getApp()._options.globalData;

extendLocale({
  "Electricity": { "en-US": "Elec.", "pt-BR": "Elét.", "es-ES": "Eléc." },
  "Water": { "en-US": "Water", "pt-BR": "Água", "es-ES": "Agua" },
  "Gas": { "en-US": "Gas", "pt-BR": "Gás", "es-ES": "Gas" },
  "Other": { "en-US": "Other", "pt-BR": "Outros", "es-ES": "Otros" },
  "No energy sensors": { "en-US": "No energy sensors", "pt-BR": "Nenhum sensor de energia", "es-ES": "No hay sensores de energía" },
  "Energy": { "en-US": "Energy", "pt-BR": "Energia", "es-ES": "Energía" },
});

const { width: DEVICE_WIDTH, height: DEVICE_HEIGHT } = hmSetting.getDeviceInfo();
const MARGIN = 16;
const TOP = 46; // skip the rounded top border
const PAGE_SIZE = 4;
const ROW = 72;
const REFRESH_MS = 60000;
const TABS = [
  { id: "electricity", label: "Electricity" },
  { id: "water", label: "Water" },
  { id: "gas", label: "Gas" },
  { id: "other", label: "Other" },
];

Page({
  state: {
    widgets: [],
    alive: false,
    loaded: false,
    tabIndex: 0,
    pageIndex: 0,
    categories: { electricity: [], water: [], gas: [], other: [] },
    timer: null,
  },
  build() {
    this.state.alive = true;
    this.drawMessage(t("Loading..."));
    this.bindControls();
    this.load();
    this.state.timer = timer.createTimer(REFRESH_MS, REFRESH_MS, () => this.load());
  },
  // One listener of each kind is allowed in 1.0: unregister before registering, and again in onDestroy.
  bindControls() {
    const s = this.state;
    hmApp.unregisterGestureEvent();
    hmApp.registerGestureEvent((event) => {
      if (!s.alive) return false;
      const step = event === hmApp.gesture.LEFT ? 1 : event === hmApp.gesture.RIGHT ? -1 : 0;
      const target = s.tabIndex + step;
      if (!step || target < 0 || target >= TABS.length) return false;
      s.tabIndex = target;
      s.pageIndex = 0;
      this.render();
      return true;
    });
    hmApp.unregisterSpinEvent();
    hmApp.registerSpinEvent((key, degree) => {
      if (!s.alive || !degree) return false;
      const turn = crownAccumulate(s.crownAcc || 0, degree);
      s.crownAcc = turn.acc;
      if (!turn.dir) return false;
      const target = s.pageIndex + turn.dir; // clockwise = next page
      if (target < 0 || target >= this.pageCount()) return false;
      s.pageIndex = target;
      this.render();
      return true;
    });
  },
  load() {
    messageBuilder
      .request({ method: "GET_ENERGY" })
      .then(({ result, error }) => {
        if (!this.state.alive) return;
        if (error) throw new Error(String(error));
        this.state.categories = categorizeEnergy(result || []);
        this.state.loaded = true;
        this.render();
      })
      .catch((e) => {
        // A failed periodic refresh keeps the list on screen; only the first load shows the error.
        if (!this.state.alive || this.state.loaded) return;
        this.drawMessage(`${t("An error occurred")}:\n${(e && e.message) || e}`);
      });
  },
  items() {
    return this.state.categories[TABS[this.state.tabIndex].id] || [];
  },
  pageCount() {
    return Math.max(1, Math.ceil(this.items().length / PAGE_SIZE));
  },
  add(type, props) {
    const widget = hmUI.createWidget(type, props);
    this.state.widgets.push(widget);
    return widget;
  },
  clearWidgets() {
    this.state.widgets.forEach((w) => hmUI.deleteWidget(w));
    this.state.widgets = [];
  },
  drawMessage(text) {
    this.clearWidgets();
    this.add(hmUI.widget.TEXT, {
      x: 0,
      y: TOP,
      w: DEVICE_WIDTH,
      h: DEVICE_HEIGHT - TOP * 2,
      text,
      text_size: 18,
      color: 0xffffff,
      align_h: hmUI.align.CENTER_H,
      align_v: hmUI.align.CENTER_V,
    });
  },
  render() {
    const s = this.state;
    this.clearWidgets();

    const tabW = Math.floor((DEVICE_WIDTH - MARGIN * 2) / TABS.length);
    TABS.forEach((tab, i) => {
      this.add(hmUI.widget.BUTTON, {
        x: MARGIN + i * tabW,
        y: TOP + 8,
        w: tabW - 4,
        h: 40,
        radius: 12,
        text: t(tab.label),
        text_size: 14,
        normal_color: i === s.tabIndex ? 0x0986d4 : 0x333333,
        press_color: 0x61cef2,
        click_func: () => {
          if (s.tabIndex === i) return;
          s.tabIndex = i;
          s.pageIndex = 0;
          this.render();
        },
      });
    });

    const items = this.items();
    if (!items.length) {
      this.add(hmUI.widget.TEXT, {
        x: 0,
        y: 150,
        w: DEVICE_WIDTH,
        h: 40,
        text: t("No energy sensors"),
        text_size: 16,
        color: 0xaaaaaa,
        align_h: hmUI.align.CENTER_H,
      });
      return;
    }

    const pages = this.pageCount();
    if (s.pageIndex >= pages) s.pageIndex = pages - 1;
    let y = TOP + 64;
    items.slice(s.pageIndex * PAGE_SIZE, (s.pageIndex + 1) * PAGE_SIZE).forEach((item) => {
      const value = String(item.state); // the app side already appends the unit
      this.add(hmUI.widget.TEXT, {
        x: MARGIN, y, w: DEVICE_WIDTH - MARGIN * 2, h: 26,
        text: item.title || item.key, text_size: 16, color: 0xaaaaaa, align_h: hmUI.align.CENTER_H,
      });
      this.add(hmUI.widget.TEXT, {
        x: MARGIN, y: y + 26, w: DEVICE_WIDTH - MARGIN * 2, h: 34,
        text: value, text_size: 22, color: 0xffffff, align_h: hmUI.align.CENTER_H,
      });
      y += ROW;
    });

    if (pages > 1) {
      this.add(hmUI.widget.TEXT, {
        x: 0, y: y + 4, w: DEVICE_WIDTH, h: 28,
        text: `${s.pageIndex + 1}/${pages}`, text_size: 15, color: 0x888888, align_h: hmUI.align.CENTER_H,
      });
    }
  },
  onDestroy() {
    this.state.alive = false;
    hmApp.unregisterGestureEvent();
    hmApp.unregisterSpinEvent();
    if (this.state.timer !== null) timer.stopTimer(this.state.timer);
    this.state.timer = null;
    this.clearWidgets();
  },
});
