import { t } from "../../lib/i18n";
import { DEVICE_WIDTH } from "../home/index.style";
import { entityPage } from "../../lib/entity-page";
import { COVER_FEATURE, rowX, supportsFeature } from "../../lib/controls";

Page(
    entityPage(function (item) {
        const a = item.attributes || {};
        const f = a.supported_features;
        this.title(item.title);

        const buttons = [
            [COVER_FEATURE.OPEN, t("open"), "open_cover"],
            [COVER_FEATURE.STOP, t("stop"), "stop_cover"],
            [COVER_FEATURE.CLOSE, t("close"), "close_cover"],
        ].filter(([bit]) => supportsFeature(f, bit));
        const xs = rowX(buttons.length, 120, 8, DEVICE_WIDTH / 2);
        buttons.forEach(([, text, service], i) =>
            this.button({ x: xs[i], y: 76, w: 120, h: 48, text, onClick: () => this.act(service) })
        );

        const withPosition = supportsFeature(f, COVER_FEATURE.SET_POSITION);
        if (withPosition) {
            const setPos = this.debounced("position", (position) => this.act("set_cover_position", { position }));
            this.stepper({ y: 150, value: a.current_position || 0, min: 0, max: 100, step: 10, unit: "%", onChange: setPos });
        }
        this.text({ y: withPosition ? 300 : 216, h: 40, text: item.state, color: 0x8e8e93 });
    })
);
