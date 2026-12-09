import { t } from "../../lib/i18n";
import { SAA_ACTIONS, saaCommand } from "../../lib/sleep";

const { messageBuilder } = getApp()._options.globalData;

const { width: DEVICE_WIDTH, height: DEVICE_HEIGHT } = hmSetting.getDeviceInfo();
const TOP = 46; // skip the rounded top border
const CONFIRM_MS = 3000;
// SaA updates its status entity a moment after the intent is handled.
const REFRESH_MS = 2000;

Page({
  state: { widgets: [], alive: false, config: null, status: "", armed: false, timer: null, busy: false },
  build() {
    this.state.alive = true;
    this.state.busy = false;
    this.state.armed = false;
    this.state.status = "";
    this.drawMessage(t("Loading..."));
    this.load();
  },
  // Same GET_CONFIG / GET_ENTITY / CALL_SERVICE contract the modern page uses.
  async ask(payload) {
    const { result, error } = await messageBuilder.request(payload);
    if (error) throw new Error(String(error));
    return result;
  },
  async load() {
    try {
      const config = (await this.ask({ method: "GET_CONFIG" })) || {};
      if (!this.state.alive) return;
      this.state.config = config;
      if (config.saaNotifyService) await this.loadStatus();
      else this.render();
    } catch (e) {
      if (this.state.alive) this.drawMessage(`${t("An error occurred")}:\n${(e && e.message) || e}`);
    }
  },
  async loadStatus() {
    const entityId = this.state.config.saaStatusEntity;
    if (entityId) {
      try {
        const entity = await this.ask({ method: "GET_ENTITY", entity_id: entityId });
        this.state.status = entity ? `${entity.title}\n${entity.state}` : "";
      } catch (e) {
        this.state.status = String((e && e.message) || e);
      }
    }
    if (this.state.alive) this.render();
  },
  async act(action) {
    // One command at a time: a second tap would send START twice and leak a wait timer.
    if (this.state.busy) return;
    this.state.busy = true;
    try {
      await this.ask({
        method: "CALL_SERVICE",
        domain: "notify",
        service: this.state.config.saaNotifyService,
        data: saaCommand(action),
      });
      if (!this.state.alive) return;
      this.state.status = t("Done");
      this.render();
      await new Promise((resolve) => {
        const id = timer.createTimer(REFRESH_MS, REFRESH_MS, () => {
          timer.stopTimer(id);
          if (this.state.wait === id) this.state.wait = null;
          resolve();
        });
        this.state.wait = id;
      });
      if (this.state.alive) await this.loadStatus();
    } catch (e) {
      if (this.state.alive) {
        this.state.status = String((e && e.message) || e);
        this.render();
      }
    } finally {
      this.state.busy = false;
    }
  },
  // Stopping ends the recording, so it takes two taps; the timer resets the prompt.
  onStop() {
    const s = this.state;
    // A command is in flight: act() would drop a STOP, so say so and leave the prompt alone.
    if (s.busy) {
      s.status = t("sleep_busy");
      this.render();
      return;
    }
    if (!s.armed) {
      s.armed = true;
      s.timer = timer.createTimer(CONFIRM_MS, CONFIRM_MS, () => {
        this.stopTimer("timer");
        s.armed = false;
        if (s.alive) this.render();
      });
      this.render();
      return;
    }
    this.stopTimer("timer");
    s.armed = false;
    this.render();
    this.act(SAA_ACTIONS.STOP);
  },
  stopTimer(name) {
    if (this.state[name] !== null && this.state[name] !== undefined) timer.stopTimer(this.state[name]);
    this.state[name] = null;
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
      x: 0, y: TOP, w: DEVICE_WIDTH, h: DEVICE_HEIGHT - TOP * 2,
      text, text_size: 18, color: 0xffffff, align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
    });
  },
  render() {
    const s = this.state;
    if (!s.config.saaNotifyService) {
      this.drawMessage(t("saa_not_configured"));
      return;
    }
    this.clearWidgets();
    this.add(hmUI.widget.TEXT, {
      x: 0, y: TOP, w: DEVICE_WIDTH, h: 34,
      text: t("sleep_as_android"), text_size: 22, color: 0xffffff, align_h: hmUI.align.CENTER_H,
    });
    this.add(hmUI.widget.TEXT, {
      x: 16, y: TOP + 40, w: DEVICE_WIDTH - 32, h: 80,
      text: s.status, text_size: 16, color: 0xaaaaaa, align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
    });
    this.add(hmUI.widget.BUTTON, {
      x: DEVICE_WIDTH / 4, y: TOP + 130, w: DEVICE_WIDTH / 2, h: 56, radius: 20,
      text: t("start_tracking"), normal_color: 0x5e5ce6, press_color: 0x7a79ee,
      click_func: () => this.act(SAA_ACTIONS.START),
    });
    this.add(hmUI.widget.BUTTON, {
      x: DEVICE_WIDTH / 4, y: TOP + 200, w: DEVICE_WIDTH / 2, h: 56, radius: 20,
      text: t(s.armed ? "tap_again_to_confirm" : "stop_tracking"),
      normal_color: s.armed ? 0xd32f2f : 0x333333, press_color: 0x555555,
      click_func: () => this.onStop(),
    });
  },
  onDestroy() {
    this.state.alive = false;
    this.stopTimer("timer");
    this.stopTimer("wait");
    this.clearWidgets();
  },
});
