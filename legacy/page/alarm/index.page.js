import { t } from "../../lib/i18n";
import { DEVICE_WIDTH } from "../home/index.style";
import { entityPage } from "../../lib/entity-page";
import { alarmPolicy } from "../../lib/controls";

// No code keypad on the legacy build: only the buttons alarmPolicy allows without a code.
Page(
    entityPage(function (item) {
        const policy = alarmPolicy(item.attributes);
        this.title(item.title);
        this.text({ y: 76, h: 40, text: item.state });
        if (policy.needsCode) {
            this.text({ y: 116, h: 32, text: t("alarm_code_required"), size: 17, color: 0x8e8e93 });
        }

        const buttons = [
            ...(policy.canArm
                ? [
                      { text: t("arm_home"), onClick: () => this.act("alarm_arm_home") },
                      { text: t("arm_away"), onClick: () => this.act("alarm_arm_away") },
                  ]
                : []),
            // Disarming takes two taps, like unlocking a lock.
            ...(policy.canDisarm
                ? [{
                      text: t(this.isArmed("disarm") ? "tap_again_to_confirm" : "disarm"),
                      color: this.isArmed("disarm") ? 0xd32f2f : 0x333333,
                      onClick: () => {
                          if (this.confirm("disarm")) this.act("alarm_disarm");
                      },
                  }]
                : []),
        ];
        buttons.forEach((b, i) =>
            this.button({ x: DEVICE_WIDTH / 2 - 140, y: 168 + i * 76, w: 280, h: 64, ...b })
        );
    })
);
