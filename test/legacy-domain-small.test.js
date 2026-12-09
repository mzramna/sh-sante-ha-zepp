// A small screen (200x200): the domain pages shrink their 480 grid so nothing leaves the display.
import { test } from "node:test";
import assert from "node:assert/strict";
import { installHm, openLegacy } from "./helpers/legacy.js";

const hm = installHm({ width: 200, height: 200 });

test("climate, cover and alarm stay inside a 200x200 display; unknown states stay raw", async () => {
  const label = { climate: "Heat", cover: "weird_state", alarm: "Armed home" };
  const cases = [
    ["climate", { key: "climate.a", type: "climate", state: "heat", attributes: { hvac_modes: ["off", "heat", "cool", "auto"], temperature: 21, current_temperature: 19 } }],
    ["cover", { key: "cover.a", type: "cover", state: "weird_state", attributes: { supported_features: 15, current_position: 50 } }],
    ["alarm", { key: "alarm_control_panel.a", type: "alarm_control_panel", state: "armed_home", attributes: {} }],
  ];
  for (const [dir, ent] of cases) {
    hm.widgets.length = 0;
    hm.respond({ GET_ENTITY: { result: ent } });
    const page = await openLegacy(`legacy/page/${dir}/index.page.js`, { key: ent.key, title: ent.key, state: ent.state, type: ent.type });
    for (const w of hm.widgets.filter((x) => x.props.x != null && x.props.w != null)) {
      const { x, y, w: ww, h } = w.props;
      assert.ok(x >= 0 && y >= 0 && x + ww <= 200 && y + h <= 200, `${dir}: ${w.props.text} at ${x},${y} ${ww}x${h}`);
    }
    assert.ok(hm.widgets.some((w) => w.props.text === label[dir]), `${dir} shows ${label[dir]}`);
    page.onDestroy();
  }
});

test("tState translates known states and keeps unknown ones raw", async () => {
  const { tState } = await import("../legacy/lib/i18n.js");
  assert.equal(tState("armed_away"), "Armed away");
  assert.equal(tState("wat"), "wat");
});
