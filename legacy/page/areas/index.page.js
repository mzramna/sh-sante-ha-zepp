// Areas (API 1.0): the enabled entities grouped by Home Assistant area, read-only. Tapping a light or
// media player opens its details, as the devices list does; the other rows only show the state.
import { t } from "../../lib/i18n";
import { DEVICE_HEIGHT, DEVICE_WIDTH, TOP_BOTTOM_OFFSET } from "../home/index.style";
import { groupByArea } from "../../setting/logic";

const { messageBuilder } = getApp()._options.globalData;

const logger = DeviceRuntimeCore.HmLogger.getLogger("ha-zepp-main");

Page({
  state: {
    widgets: [],
    y: TOP_BOTTOM_OFFSET,
    alive: false,
  },
  build() {
    logger.debug("areas page build invoked");
    this.state.alive = true;
    if (hmBle.connectStatus() !== true) {
      this.drawTextMessage(t("No connection to\n the application"));
      return;
    }
    this.drawTextMessage(t("Loading..."));
    messageBuilder
      .request({ method: "GET_ENTITY_LIST" })
      .then(({ result, error }) => {
        if (!this.state.alive) return;
        if (error) {
          this.drawTextMessage(`${t("An error occurred")}:\n${error}`);
          return;
        }
        this.render(result || []);
      })
      .catch((res) => {
        if (!this.state.alive) return;
        this.drawTextMessage(t("An error occurred"));
        console.log(res);
      });
    hmUI.setLayerScrolling(true);
  },
  clearWidgets() {
    this.state.widgets.forEach((widget) => hmUI.deleteWidget(widget));
    this.state.widgets = [];
    this.state.y = TOP_BOTTOM_OFFSET;
    if (typeof hmUI.redraw === "function") hmUI.redraw();
  },
  createWidget(...args) {
    const widget = hmUI.createWidget(...args);
    this.state.widgets.push(widget);
    return widget;
  },
  createHeader(name) {
    this.createWidget(hmUI.widget.TEXT, {
      x: 0,
      y: this.state.y,
      w: DEVICE_WIDTH,
      h: 30,
      text: name,
      text_size: 19,
      color: 0xffd700,
      align_h: hmUI.align.CENTER_H,
    });
    this.state.y += 32;
  },
  createEntity(item) {
    const hasDetails = item.type === "light" || item.type === "media_player";
    const titleHeight = 28;
    const stateHeight = 26;
    const detailsHeight = hasDetails ? 36 : 0;
    this.createWidget(hmUI.widget.TEXT, {
      x: 0,
      y: this.state.y,
      w: DEVICE_WIDTH,
      h: titleHeight,
      text: item.title,
      text_size: 17,
      color: 0xaaaaaa,
      align_h: hmUI.align.CENTER_H,
    });
    this.createWidget(hmUI.widget.TEXT, {
      x: 0,
      y: this.state.y + titleHeight,
      w: DEVICE_WIDTH,
      h: stateHeight,
      text: item.state,
      text_size: 16,
      color: 0xffffff,
      align_h: hmUI.align.CENTER_H,
    });
    if (hasDetails) {
      this.createWidget(hmUI.widget.BUTTON, {
        x: DEVICE_WIDTH / 4,
        y: this.state.y + titleHeight + stateHeight,
        w: DEVICE_WIDTH / 2,
        h: detailsHeight,
        text: t("details"),
        normal_color: 0x18bcf2,
        press_color: 0x61cef2,
        radius: 20,
        click_func: () => {
          hmApp.gotoPage({
            file: `page/${item.type}/index.page`,
            param: JSON.stringify(item),
          });
        },
      });
    }
    this.state.y += titleHeight + stateHeight + detailsHeight + 10;
  },
  render(list) {
    this.clearWidgets();
    const groups = groupByArea(list);
    if (groups.length === 0) {
      this.drawTextMessage(t("No areas"));
      return;
    }
    groups.forEach((group) => {
      this.createHeader(group.area_id === "unassigned" ? t("No Area") : group.name);
      group.entities.forEach((item) => this.createEntity(item));
      this.state.y += 10;
    });
  },
  onDestroy() {
    this.state.alive = false;
    this.clearWidgets();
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
});
