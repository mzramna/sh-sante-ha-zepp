// Areas (API 1.0): the enabled entities grouped by Home Assistant area, read-only. Tapping a light or
// media player opens its details, as the devices list does; the other rows only show the state.
import { t, tState } from "../../lib/i18n";
import { DEVICE_HEIGHT, DEVICE_WIDTH, TOP_BOTTOM_OFFSET } from "../home/index.style";
import { areaRowsOf } from "../../setting/logic";

const PAGE_SIZE = 8;

const areaName = (group) => (group.area_id === "unassigned" ? t("No Area") : group.name);

const { messageBuilder } = getApp()._options.globalData;

const logger = DeviceRuntimeCore.HmLogger.getLogger("ha-zepp-main");

Page({
  state: {
    widgets: [],
    rows: [],
    currentPage: 0,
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
    if (this.state.y > TOP_BOTTOM_OFFSET) this.state.y += 10; // gap between areas, as before paging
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
      text: tState(item.state),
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
  createPaginationControls(totalPages) {
    const btnWidth = Math.floor(DEVICE_WIDTH / 3);
    const btnHeight = 36;
    const yPos = this.state.y + 6;

    this.createWidget(hmUI.widget.TEXT, {
      x: 0,
      y: yPos,
      w: DEVICE_WIDTH,
      h: 22,
      text: `${this.state.currentPage + 1} / ${totalPages}`,
      text_size: 15,
      color: 0x888888,
      align_h: hmUI.align.CENTER_H,
    });

    const btnY = yPos + 26;

    if (this.state.currentPage > 0) {
      this.createWidget(hmUI.widget.BUTTON, {
        x: 20,
        y: btnY,
        w: btnWidth,
        h: btnHeight,
        text: t("Prev"),
        text_size: 14,
        radius: 12,
        normal_color: 0x1e293b,
        press_color: 0x334155,
        color: 0xffffff,
        click_func: () => {
          this.state.currentPage--;
          this.createAndUpdateList();
        },
      });
    }

    if (this.state.currentPage < totalPages - 1) {
      this.createWidget(hmUI.widget.BUTTON, {
        x: DEVICE_WIDTH - btnWidth - 20,
        y: btnY,
        w: btnWidth,
        h: btnHeight,
        text: t("Next"),
        text_size: 14,
        radius: 12,
        normal_color: 0x1e293b,
        press_color: 0x334155,
        color: 0xffffff,
        click_func: () => {
          this.state.currentPage++;
          this.createAndUpdateList();
        },
      });
    }

    this.state.y = btnY + btnHeight + 8;
  },
  // Pages the flattened rows (area headers and entities), PAGE_SIZE rows at a time.
  createAndUpdateList() {
    this.clearWidgets();
    const rows = this.state.rows;
    const totalPages = Math.ceil(rows.length / PAGE_SIZE);
    const start = this.state.currentPage * PAGE_SIZE;
    // a page that starts inside an area repeats that area's header (not counted in PAGE_SIZE)
    if (rows[start] && rows[start].kind === "entity") {
      for (let i = start - 1; i >= 0; i--) {
        if (rows[i].kind === "area") {
          this.createHeader(areaName(rows[i].group));
          break;
        }
      }
    }
    rows.slice(start, start + PAGE_SIZE).forEach((row) => {
      if (row.kind === "area") {
        this.createHeader(areaName(row.group));
      } else {
        this.createEntity(row.item);
      }
    });
    if (totalPages > 1) {
      this.createPaginationControls(totalPages);
    }
    // bottom spacer, as devices does, so the last row clears the rounded border
    this.createWidget(hmUI.widget.TEXT, { x: 0, y: this.state.y, w: DEVICE_WIDTH, h: TOP_BOTTOM_OFFSET });
  },
  render(list) {
    this.state.rows = areaRowsOf(list);
    this.state.currentPage = 0;
    if (this.state.rows.length === 0) {
      this.drawTextMessage(t("No areas"));
      return;
    }
    this.createAndUpdateList();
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
