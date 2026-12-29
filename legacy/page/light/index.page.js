import {t, extendLocale} from "../../lib/i18n";
import { DEVICE_HEIGHT, DEVICE_WIDTH } from "../home/index.style";
import { lightLayout, lightModes, modeSpec, modeColor, modePayload, stepValue } from "../../lib/light-modes";
const { messageBuilder } = getApp()._options.globalData;
const logger = DeviceRuntimeCore.HmLogger.getLogger("ha-zepp-light");

const SEND_DELAY_MS = 600;
const { ring: RING_SIZE, ringY: RING_Y, stepW: STEP_W, btnW: BTN_W } = lightLayout(DEVICE_WIDTH, DEVICE_HEIGHT);

extendLocale({
    "Mode brightness": { "en-US": "Brightness", "pt-BR": "Potência", "es-ES": "Brillo" },
    "Mode color_temp": { "en-US": "Color temperature", "pt-BR": "Tonalidade", "es-ES": "Temperatura" },
    "Mode color": { "en-US": "Color", "pt-BR": "Coloração", "es-ES": "Color" },
    "Light on": { "en-US": "On", "pt-BR": "Ligada", "es-ES": "Encendida" },
    "Light off": { "en-US": "Off", "pt-BR": "Desligada", "es-ES": "Apagada" },
});

Page({
    state: {
        item: null,
        widgets: [],
        rendered: false,
        alive: false,
        modes: [],
        modeIndex: 0,
        mode: null,
        spec: null,
        value: 0,
        ring: null,
        sendTimer: null,
        pending: null
    },
    createWidget(...args) {
        const widget = hmUI.createWidget(...args);
        this.state.widgets.push(widget);
        return widget;
    },
    clearWidgets() {
        this.state.widgets.forEach((widget) => {
            hmUI.deleteWidget(widget);
        });
        this.state.widgets = [];
        this.state.rendered = false;
        if (typeof hmUI.redraw === 'function') {
          hmUI.redraw();
        } else {
          logger.debug("Zepp OS 1 not supported redraw function.");
        }
    },
    drawTextMessage(message) {
        this.clearWidgets();
        this.createWidget(hmUI.widget.TEXT, {
            x: 0,
            y: 0,
            w: DEVICE_WIDTH,
            h: DEVICE_HEIGHT,
            text: message,
            text_size: 18,
            color: 0xffffff,
            align_h: hmUI.align.CENTER_H,
            align_v: hmUI.align.CENTER_V,
        });
    },
    drawWait() {
        return this.createWidget(hmUI.widget.IMG_ANIM, {
            anim_path: 'loading',
            anim_prefix: 'loading',
            anim_ext: 'png',
            anim_fps: 30,
            anim_size: 60,
            repeat_count: 0,
            anim_status: hmUI.anim_status.START,
            x: DEVICE_WIDTH / 2 - 150/2,
            y: DEVICE_HEIGHT / 2 - 150/2,
          });
    },
    drawError(message) {
        let text = "An error occurred";
        if (typeof message === 'string') {
            text += ':\n';
            text += message;
        }
        return this.drawTextMessage(text);
    },
    getEntityInfo() {
        messageBuilder
            .request({ method: "GET_ENTITY", entity_id: this.state.item.key })
            .then(({ result, error }) => {
                if (!this.state.alive) return;
                if (error) {
                    this.drawError(error);
                    return;
                }
                this.state.item = result;
                this.drawElements();
            })
            .catch((res) => {
                this.drawError();
                console.log(res);
            });
    },
    // Reload after a change, unless another one is waiting to be sent (it would jump back).
    reload() {
        if (this.state.alive && !this.state.sendTimer) this.getEntityInfo();
    },
    button({ x, y, w, h, text, color = 0x333333, onClick }) {
        return this.createWidget(hmUI.widget.BUTTON, {
            x, y, w, h, radius: h / 2, text, text_size: 22, color: 0xffffff,
            normal_color: color, press_color: 0x0986d4, click_func: onClick,
        });
    },
    // Ring with the value in the middle; the centre tap toggles the light. Returns { set(v) }.
    drawRing(mode, spec) {
        const x = DEVICE_WIDTH / 2 - RING_SIZE / 2;
        this.createWidget(hmUI.widget.ARC, { x, y: RING_Y, w: RING_SIZE, h: RING_SIZE, start_angle: -225, end_angle: 45, color: 0x3a3a3c, line_width: 20 });
        const fg = this.createWidget(hmUI.widget.ARC, { x, y: RING_Y, w: RING_SIZE, h: RING_SIZE, start_angle: -225, end_angle: -225, color: modeColor(mode, spec.value), line_width: 20 });
        const label = this.createWidget(hmUI.widget.TEXT, {
            x, y: RING_Y + RING_SIZE / 2 - 30, w: RING_SIZE, h: 60, text: "", text_size: 40, color: 0xffffff,
            align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
        });
        const set = (v) => {
            const angle = -225 + ((v - spec.min) / (spec.max - spec.min || 1)) * 270;
            fg.setProperty(hmUI.prop.MORE, { start_angle: -225, end_angle: angle, color: modeColor(mode, v) });
            label.setProperty(hmUI.prop.MORE, { text: `${Math.round(v * 10) / 10}${spec.unit}` });
        };
        set(spec.value);
        label.addEventListener(hmUI.event.CLICK_UP, () => this.toggle());
        this.button({ x: DEVICE_WIDTH / 2 - STEP_W - 10, y: RING_Y + RING_SIZE + 8, w: STEP_W, h: 56, text: "-", onClick: () => this.step(-1) });
        this.button({ x: DEVICE_WIDTH / 2 + 10, y: RING_Y + RING_SIZE + 8, w: STEP_W, h: 56, text: "+", onClick: () => this.step(1) });
        return { set };
    },
    toggle() {
        const s = this.state;
        if (!s.rendered) return;
        const reload = () => this.reload();
        messageBuilder
            .request({ method: "TOGGLE_SWITCH", entity_id: s.item.key, value: s.item.state !== "on", service: s.item.type })
            .then(reload, reload);
    },
    // One step on the current mode's grid; returns false at the limit (nothing to consume).
    step(direction, size = this.state.spec && this.state.spec.step) {
        const s = this.state;
        if (!s.ring) return false;
        const next = stepValue(s.value, size, direction, s.spec.min, s.spec.max);
        if (next === s.value) return false;
        s.value = next;
        s.ring.set(next);
        this.queueSend(next);
        return true;
    },
    // Crown: clockwise (negative degree) increases, as in the modern build.
    onCrown(degree) {
        if (!degree) return false;
        // One click moves brightness by 1%; the other modes keep their step.
        return this.step(degree < 0 ? 1 : -1, this.state.mode === "brightness" ? 1 : undefined);
    },
    onSwipe(event) {
        const s = this.state;
        if (s.modes.length <= 1) return false;
        if (event === hmApp.gesture.LEFT) return this.switchMode((s.modeIndex + 1) % s.modes.length);
        if (event === hmApp.gesture.RIGHT && s.modeIndex > 0) return this.switchMode(s.modeIndex - 1);
        return false;
    },
    nextMode() {
        const s = this.state;
        if (s.modes.length > 1) this.switchMode((s.modeIndex + 1) % s.modes.length);
    },
    switchMode(index) {
        this.state.modeIndex = index;
        this.drawElements();
        return true;
    },
    // Debounced: the value is sent once the user stops turning for SEND_DELAY_MS.
    queueSend(value) {
        const s = this.state;
        s.pending = { mode: s.mode, value };
        if (s.sendTimer) timer.stopTimer(s.sendTimer);
        s.sendTimer = timer.createTimer(SEND_DELAY_MS, SEND_DELAY_MS, (page) => page.sendPending(), this);
    },
    sendPending() {
        const s = this.state;
        if (s.sendTimer) timer.stopTimer(s.sendTimer);
        s.sendTimer = null;
        const p = s.pending;
        s.pending = null;
        if (!p || !s.alive) return;
        const reload = () => this.reload();
        messageBuilder
            .request({ method: "LIGHT_SET", entity_id: s.item.key, service: s.item.type, value: JSON.stringify(modePayload(p.mode, p.value, s.item.attributes)) })
            .then(reload, reload);
    },
    // One listener each (1.0 rule): unregister before registering, and again in onDestroy.
    bindInputs() {
        const s = this.state;
        hmApp.unregisterGestureEvent();
        hmApp.unregisterSpinEvent();
        if (!s.modes.length) return;
        hmApp.registerGestureEvent((event) => this.onSwipe(event));
        hmApp.registerSpinEvent((key, degree) => this.onCrown(degree));
    },
    drawElements() {
        const s = this.state;
        s.rendered = false;
        this.clearWidgets();

        if (!s.item || typeof s.item !== 'object') {
            this.drawError("Wrong entity data " + typeof s.item);
            return;
        }

        const attrs = s.item.attributes || {};
        const effects = attrs.effect_list || [];
        s.modes = lightModes(attrs.supported_color_modes, attrs);
        if (s.modeIndex >= s.modes.length) s.modeIndex = 0;

        // Created first, so the controls drawn after it take their own taps.
        if (s.modes.length > 1) {
            this.createWidget(hmUI.widget.FILL_RECT, { x: 0, y: 0, w: DEVICE_WIDTH, h: DEVICE_HEIGHT, color: 0x000000 })
                .addEventListener(hmUI.event.CLICK_UP, () => this.nextMode());
        }

        this.createWidget(hmUI.widget.TEXT, {
            x: 0, y: 20, w: DEVICE_WIDTH, h: 40, text: s.item.title, text_size: 19, color: 0xffffff, align_h: hmUI.align.CENTER_H,
        });

        const on = s.item.state === "on";
        const withEffect = effects.length > 0;
        this.button({
            x: withEffect ? DEVICE_WIDTH / 2 - BTN_W - 10 : DEVICE_WIDTH / 2 - BTN_W / 2, y: 70, w: BTN_W, h: 56,
            text: t(on ? "Light on" : "Light off"), color: on ? 0xffc107 : 0x333333, onClick: () => this.toggle(),
        });
        if (withEffect) {
            this.button({
                x: DEVICE_WIDTH / 2 + 10, y: 70, w: BTN_W, h: 56, text: attrs.effect || t("Effect"),
                onClick: () => hmApp.gotoPage({ file: `page/light/effectPicker.page`, param: JSON.stringify(s.item) }),
            });
        }

        if (s.modes.length) {
            s.mode = s.modes[s.modeIndex];
            s.spec = modeSpec(s.mode, attrs);
            s.value = s.spec.value;
            const name = t(`Mode ${s.mode}`);
            this.createWidget(hmUI.widget.TEXT, {
                x: 0, y: 140, w: DEVICE_WIDTH, h: 28,
                text: s.modes.length > 1 ? `${name} (${s.modeIndex + 1}/${s.modes.length})` : name,
                text_size: 17, color: 0x8e8e93, align_h: hmUI.align.CENTER_H,
            });
            s.ring = this.drawRing(s.mode, s.spec);
        } else {
            s.ring = null;
        }
        this.bindInputs();

        if (Object.keys(attrs).length === 0) {
            this.createWidget(hmUI.widget.TEXT, {
                x: 0, y: 140, w: DEVICE_WIDTH, h: DEVICE_HEIGHT - 140,
                text: t("Nothing here because the light is off"), text_size: 18, color: 0xffffff,
                align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
            });
        }

        s.rendered = true;
    },
    onInit(param) {
        logger.log('onInit');
        this.state.alive = true;
        this.state.item = JSON.parse(param);
        this.drawWait();
        this.getEntityInfo();
    },
    build() {
        hmUI.setLayerScrolling(false);
    },
    onDestroy() {
        // Send what is still waiting for its debounce, while the page can still reload.
        this.sendPending();
        this.state.alive = false;
        hmApp.unregisterGestureEvent();
        hmApp.unregisterSpinEvent();
        hmUI.setStatusBarVisible(false);
    }
});
