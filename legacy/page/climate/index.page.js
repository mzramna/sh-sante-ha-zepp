import { t, tState } from "../../lib/i18n";
import { entityPage, ACCENT } from "../../lib/entity-page";
import { pickHvacModes, rowX } from "../../lib/controls";

Page(
    entityPage(function (item) {
        const a = item.attributes || {};
        this.title(item.title);

        const modes = pickHvacModes(a.hvac_modes, item.state);
        // 4 buttons of 82 span x=67..413: the chord of a round 480 screen at y=76 is ~65..415.
        const bw = modes.length > 3 ? 82 : 104;
        const xs = rowX(modes.length, bw, modes.length > 3 ? 6 : 8, 240);
        modes.forEach((mode, i) =>
            this.button({
                x: xs[i], y: 76, w: bw, h: 48, text: tState(mode), color: mode === item.state ? ACCENT : 0x333333,
                onClick: () => this.act("set_hvac_mode", { hvac_mode: mode }),
            })
        );

        if (a.temperature != null) {
            // One change is sent, after the value settles.
            const setTemp = this.debounced("temperature", (temperature) => this.act("set_temperature", { temperature }));
            this.stepper({
                y: 140, value: a.temperature, min: a.min_temp || 7, max: a.max_temp || 35,
                step: a.target_temp_step || 0.5, unit: "°", onChange: setTemp,
            });
        }
        if (a.current_temperature != null) {
            this.text({ y: 300, h: 32, text: `${t("current")} ${a.current_temperature}°`, size: 17, color: 0x8e8e93 });
        }
    })
);
