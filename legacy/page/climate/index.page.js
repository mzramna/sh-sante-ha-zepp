import { t } from "../../lib/i18n";
import { DEVICE_WIDTH } from "../home/index.style";
import { entityPage, ACCENT } from "../../lib/entity-page";
import { pickHvacModes, rowX } from "../../lib/controls";

Page(
    entityPage(function (item) {
        const a = item.attributes || {};
        this.title(item.title);

        const modes = pickHvacModes(a.hvac_modes, item.state);
        const xs = rowX(modes.length, 104, 8, DEVICE_WIDTH / 2);
        modes.forEach((mode, i) =>
            this.button({
                x: xs[i], y: 76, w: 104, h: 48, text: mode, color: mode === item.state ? ACCENT : 0x333333,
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
