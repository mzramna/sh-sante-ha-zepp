import { t } from "../../lib/i18n";
import { DEVICE_WIDTH } from "../home/index.style";
import { entityPage } from "../../lib/entity-page";
import { VACUUM_FEATURE, rowX, supportsFeature } from "../../lib/controls";

Page(
    entityPage(function (item) {
        const a = item.attributes || {};
        // Old integrations send no supported_features: show every command.
        const can = (bit) => a.supported_features == null || supportsFeature(a.supported_features, bit);
        this.title(item.title);
        this.text({ y: 76, h: 40, text: item.state });
        if (a.battery_level != null) {
            this.text({ y: 116, h: 32, text: `${t("battery")} ${a.battery_level}%`, size: 17, color: 0x8e8e93 });
        }

        const buttons = [
            { text: t("start"), service: "start", bit: VACUUM_FEATURE.START },
            { text: t("pause"), service: "pause", bit: VACUUM_FEATURE.PAUSE },
            { text: t("dock"), service: "return_to_base", bit: VACUUM_FEATURE.RETURN_HOME },
            { text: t("locate"), service: "locate", bit: VACUUM_FEATURE.LOCATE },
        ].filter((b) => can(b.bit));
        const xs = rowX(2, 200, 16, DEVICE_WIDTH / 2);
        buttons.forEach((b, i) =>
            this.button({
                x: xs[i % 2], y: 168 + Math.floor(i / 2) * 88, w: 200, h: 72, text: b.text,
                onClick: () => this.act(b.service),
            })
        );
    })
);
