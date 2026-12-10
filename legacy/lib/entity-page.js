// Shared lifecycle for the legacy (API 1.0) control pages, mirror of utils/entity-page.js:
//   Page(entityPage(function draw(item) { ... }))     // `this` is the page
// Loads the entity named by the page param, redraws on every reply, and stops drawing, reloading
// and sending once the page is destroyed. Pages call this.act(service, data) to run a service.
import { DEVICE_HEIGHT, DEVICE_WIDTH } from "../page/home/index.style";
const { messageBuilder } = getApp()._options.globalData;

export const RELOAD_AFTER_ACTION_MS = 1000;
export const DEBOUNCE_MS = 600;
export const CONFIRM_MS = 3000;
export const ACCENT = 0x18bcf2;

// Pages are laid out on a 480x480 grid; smaller screens shrink it (never grows), centred horizontally.
const K = Math.min(1, DEVICE_WIDTH / 480, DEVICE_HEIGHT / 480);
const OX = (DEVICE_WIDTH - 480 * K) / 2;
/** @param {number} n design units */
const u = (n) => Math.round(n * K);
/** @param {number} n design units */
const ux = (n) => OX + u(n);

/**
 * @param {(this: any, item: any) => void} draw draws the controls of one entity; `this` is the page
 * @returns {Record<string, any>} a Page() definition
 */
export function entityPage(draw) {
    return {
        state: { item: null, widgets: [], alive: false, timers: [], pending: {}, debounce: {}, armed: {} },
        createWidget(...args) {
            const widget = hmUI.createWidget(...args);
            this.state.widgets.push(widget);
            return widget;
        },
        clearWidgets() {
            this.state.widgets.forEach((widget) => hmUI.deleteWidget(widget));
            this.state.widgets = [];
            if (typeof hmUI.redraw === "function") hmUI.redraw();
        },
        // setTimeout that is dropped when the page is destroyed.
        /**
         * @param {number} ms delay
         * @param {() => void} fn runs once, only while the page is alive
         * @returns {number | null} timer id, null when the page is gone
         */
        later(ms, fn) {
            const s = this.state;
            if (!s.alive) return null;
            const id = timer.createTimer(ms, ms, () => {
                timer.stopTimer(id);
                s.timers = s.timers.filter((t) => t !== id);
                if (s.alive) fn();
            });
            s.timers.push(id);
            return id;
        },
        /**
         * @param {number} id timer id from later()
         */
        cancel(id) {
            timer.stopTimer(id);
            this.state.timers = this.state.timers.filter((t) => t !== id);
        },
        /**
         * @param {string} message text shown over the whole screen
         */
        drawTextMessage(message) {
            this.clearWidgets();
            this.text({ y: 0, h: DEVICE_HEIGHT / K, text: message, size: 18, color: 0xffffff, middle: true });
        },
        /**
         * @param {unknown} message error text; non-strings only show the heading
         */
        drawError(message) {
            this.drawTextMessage("An error occurred" + (typeof message === "string" ? ":\n" + message : ""));
        },
        // Centred text over the full width unless x/w are given.
        /**
         * @param {{ x?: number, w?: number, y: number, h?: number, text: string, size?: number, color?: number, middle?: boolean }} o
         * @returns {any} the TEXT widget
         */
        text({ x, w, y, h = 36, text, size = 18, color = 0xffffff, middle = false }) {
            return this.createWidget(hmUI.widget.TEXT, {
                x: x == null ? 0 : ux(x), y: u(y), w: w == null ? DEVICE_WIDTH : u(w), h: u(h), text, text_size: u(size), color,
                align_h: hmUI.align.CENTER_H, ...(middle ? { align_v: hmUI.align.CENTER_V } : {}),
            });
        },
        /**
         * @param {string} text entity title
         * @returns {any} the TEXT widget
         */
        title(text) {
            return this.text({ y: 20, h: 40, text, size: 19 });
        },
        /**
         * @param {{ x: number, y: number, w: number, h?: number, text: string, color?: number, onClick: () => void }} o
         * @returns {any} the BUTTON widget
         */
        button({ x, y, w, h = 56, text, color = 0x333333, onClick }) {
            return this.createWidget(hmUI.widget.BUTTON, {
                x: ux(x), y: u(y), w: u(w), h: u(h), radius: u(h) / 2, text, text_size: u(20), color: 0xffffff,
                normal_color: color, press_color: 0x0986d4, click_func: onClick,
            });
        },
        // Value with - / + buttons (the legacy stand-in for the modern value ring); onChange is debounced by the caller.
        /**
         * @param {{ y: number, value: number, min: number, max: number, step: number, unit?: string, onChange: (v: number) => void }} o
         */
        stepper({ y, value, min, max, step, unit = "", onChange }) {
            let v = value;
            const label = this.text({ y, h: 60, text: `${v}${unit}`, size: 40 });
            const move = (dir) => {
                const next = Math.min(max, Math.max(min, Math.round((v + dir * step) * 100) / 100));
                if (next === v) return;
                v = next;
                label.setProperty(hmUI.prop.MORE, { text: `${v}${unit}` });
                onChange(v);
            };
            this.button({ x: 110, y: y + 68, w: 120, text: "-", onClick: () => move(-1) });
            this.button({ x: 250, y: y + 68, w: 120, text: "+", onClick: () => move(1) });
        },
        load() {
            const s = this.state;
            if (!s.alive) return Promise.resolve();
            return messageBuilder.request({ method: "GET_ENTITY", entity_id: s.item.key }).then(
                ({ result, error }) => {
                    if (!s.alive) return;
                    if (error || !result) return this.drawError(error);
                    s.item = result;
                    // Do not redraw under the user's finger while a change waits to be sent.
                    if (!Object.keys(s.pending).length) this.render();
                },
                (e) => s.alive && this.drawError(String(e))
            );
        },
        render() {
            const s = this.state;
            this.clearWidgets();
            draw.call(this, s.item);
        },
        // Runs a service on this entity, then reloads it. Resolves true when HA accepted it.
        /**
         * @param {string} service HA service name
         * @param {Record<string, any>} [data] service data
         * @param {string} [domain] defaults to the entity's domain
         * @returns {Promise<boolean>} true when HA accepted it
         */
        act(service, data = {}, domain = this.state.item.type) {
            const s = this.state;
            if (!s.alive) return Promise.resolve(false);
            return messageBuilder
                .request({ method: "CALL_SERVICE", domain, service, entity_id: s.item.key, data })
                .then(({ error }) => {
                    if (!s.alive) return false;
                    if (error) {
                        this.drawError(error);
                        return false;
                    }
                    this.later(RELOAD_AFTER_ACTION_MS, () => this.load());
                    return true;
                }, (e) => {
                    if (s.alive) this.drawError(String(e));
                    return false;
                });
        },
        // Returns fn(value) that runs send(value) once, DEBOUNCE_MS after the last call.
        /**
         * @param {string} key one pending change per key
         * @param {(value: any) => void} send
         * @returns {(value: any) => void}
         */
        debounced(key, send) {
            return (value) => {
                const s = this.state;
                if (!s.alive) return;
                if (s.debounce[key]) this.cancel(s.debounce[key]);
                const run = () => {
                    delete s.pending[key];
                    delete s.debounce[key];
                    send(value);
                };
                s.pending[key] = run;
                s.debounce[key] = this.later(DEBOUNCE_MS, run);
            };
        },
        // Two taps within CONFIRM_MS: the first arms (draw shows isArmed(key)), the second returns true.
        /**
         * @param {string} key
         * @returns {boolean} true on the confirming second tap
         */
        confirm(key) {
            const s = this.state;
            if (s.armed[key]) {
                this.cancel(s.armed[key]);
                delete s.armed[key];
                this.render();
                return true;
            }
            s.armed[key] = this.later(CONFIRM_MS, () => {
                delete s.armed[key];
                this.render();
            });
            this.render();
            return false;
        },
        /**
         * @param {string} key
         * @returns {boolean}
         */
        isArmed(key) {
            return Boolean(this.state.armed[key]);
        },
        /**
         * @param {string} param JSON of the entity ({ key, title, state, type })
         */
        onInit(param) {
            this.state.alive = true;
            this.state.item = JSON.parse(param);
            this.drawTextMessage("...");
            this.load();
        },
        build() {
            hmUI.setLayerScrolling(false);
        },
        onDestroy() {
            const s = this.state;
            // Send the changes still waiting for their debounce while the page is alive.
            Object.values(s.pending).forEach((run) => run());
            s.alive = false;
            s.timers.forEach((id) => timer.stopTimer(id));
            s.timers = [];
        },
    };
}
