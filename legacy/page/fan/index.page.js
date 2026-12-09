import { t } from "../../lib/i18n";
import { DEVICE_WIDTH } from "../home/index.style";
import { entityPage, ACCENT } from "../../lib/entity-page";
import { rowX } from "../../lib/controls";

Page(
    entityPage(function (item) {
        const a = item.attributes || {};
        this.title(item.title);

        const buttons = [
            { text: t("power"), color: item.state === "on" ? ACCENT : 0x333333, onClick: () => this.act("toggle") },
        ];
        if (a.oscillating !== undefined) {
            buttons.push({
                text: t("oscillate"), color: a.oscillating ? ACCENT : 0x333333,
                onClick: () => this.act("oscillate", { oscillating: !a.oscillating }),
            });
        }
        const xs = rowX(buttons.length, 170, 8, DEVICE_WIDTH / 2);
        buttons.forEach((b, i) => this.button({ x: xs[i], y: 76, w: 170, h: 48, ...b }));

        const withSpeed = a.percentage != null;
        if (withSpeed) {
            const setSpeed = this.debounced("percentage", (percentage) => this.act("set_percentage", { percentage }));
            this.stepper({ y: 150, value: a.percentage, min: 0, max: 100, step: a.percentage_step || 10, unit: "%", onChange: setSpeed });
        }
        this.text({ y: withSpeed ? 300 : 216, h: 40, text: item.state, color: 0x8e8e93 });
    })
);
