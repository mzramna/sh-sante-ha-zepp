import { t } from "../../lib/i18n";
import { DEVICE_WIDTH } from "../home/index.style";
import { entityPage } from "../../lib/entity-page";

Page(
    entityPage(function (item) {
        const locked = item.state === "locked";
        const armed = locked && this.isArmed("unlock");
        this.title(item.title);
        this.text({ y: 112, h: 80, text: item.state, size: 32, middle: true });
        // Unlocking takes two taps; locking goes straight through.
        this.button({
            x: DEVICE_WIDTH / 2 - 160, y: 224, w: 320, h: 96,
            text: t(armed ? "tap_again_to_confirm" : locked ? "unlock_action" : "lock_action"),
            color: armed ? 0xd32f2f : 0x333333,
            onClick: () => {
                if (!locked) this.act("lock");
                else if (this.confirm("unlock")) this.act("unlock");
            },
        });
    })
);
