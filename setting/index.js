// Phone settings page: Home Assistant access, favorites, entities, areas, energy.
// Structured into 5 dedicated tabs: access, favorites, entities, areas, energy.
// Layout rules (from sparkyfitness-zeppos): the field name is our own light Text above the control,
// TextInput/Select/Toggle carry no `label`, Select shows its value only through `settingsKey`
// (the default is written first), cards are Views (a Section title comes out dark), and every
// Text has a colour.
import { gettext } from "i18n";
import { SETTING, CONNECTION_MODES } from "../shared/protocol.js";
import { FEATURES } from "../config/build.js";
import { buildLabel } from "../utils/build-info.js";
import { DEFAULT_COLOR_FAVORITES } from "../shared/colors.js";
import { parseJson, readList, normalizeConnectionMode } from "../shared/validate.js";
import {
  SETTINGS_TABS,
  normalizeTab,
  ENTITY_FILTER_TYPES,
  SENSOR_MODES,
  CONNECTION_LABELS,
  SYNC_INTERVALS,
  PAGE_SIZE,
  paginate,
  isHttpUrl,
  normalizeNotifyService,
  normalizeStatusEntity,
  readEntities,
  filterEntities,
  setEnabled,
  setFavorite,
  moveToTop,
  maskSecret,
  tokenFromInput,
  moveFavorite,
  groupByArea,
  groupByEnergy,
} from "./logic.js";

const TAB_KEY = "settingsActiveTab"; // active tab: "access" | "favorites" | "entities" | "areas" | "energy"
const FILTER_KEY = "filter"; // entity search text
const TYPE_FILTER_KEY = "entityTypeFilter"; // "interactive" | "sensors" | "all"
const FILTER_FAV_KEY = "filterFav"; // toggle to only show favorite entities
const PAGE_KEY = "entityPage"; // pagination page index for entities
const AREA_PAGE_KEY = "areaPage"; // pagination page index for the areas tab (rows: area name or entity)
const AREA_PAGE_SIZE = 10; // area headings and entity rows per page
const THEME_KEY = "uiTheme"; // UI theme selection ("dark" | "light")
const ERRORS_KEY = "settingsErrors";
const MODE_LABELS = { none: "Off", zepp2hass: "zepp2hass", mobile_app: "Mobile app", rest: "REST API" };
const RED = "#d32f2f";

const THEMES = {
  dark: {
    bg: "#0f172a",
    cardBg: "#1e293b",
    inputBg: "#0f172a",
    border: "#334155",
    text: "#f8fafc",
    hint: "#94a3b8",
    primary: "#0ea5e9",
    primaryText: "#ffffff",
    accent: "#38bdf8",
    favGold: "#f59e0b",
    secBtnBg: "#334155",
    secBtnText: "#f8fafc",
  },
  light: {
    bg: "#f8fafc",
    cardBg: "#ffffff",
    inputBg: "#f1f5f9",
    border: "#cbd5e1",
    text: "#0f172a",
    hint: "#64748b",
    primary: "#0284c7",
    primaryText: "#ffffff",
    accent: "#0369a1",
    favGold: "#d97706",
    secBtnBg: "#e2e8f0",
    secBtnText: "#0f172a",
  },
};

function statusLine(store, hintStyle, errorStyle) {
  const status = parseJson(store.getItem(SETTING.STATUS) || "", null);
  if (!status) return [];
  return [Text({ style: status.ok ? hintStyle : errorStyle }, String(status.message || ""))];
}

function saveChecked(store, field, key, value, message) {
  if (value !== null) store.setItem(key, value);
  const errors = parseJson(store.getItem(ERRORS_KEY), {});
  if (value === null) errors[field] = message;
  else delete errors[field];
  store.setItem(ERRORS_KEY, JSON.stringify(errors));
}

AppSettingsPage({
  build(props) {
    const store = props.settingsStorage;
    const get = (key) => store.getItem(key) || "";
    const activeTab = normalizeTab(get(TAB_KEY));
    const errors = parseJson(get(ERRORS_KEY), {});
    const mode = SENSOR_MODES.includes(get(SETTING.SENSOR_MODE)) ? get(SETTING.SENSOR_MODE) : "none";
    const interval = String(Number(get(SETTING.SYNC_INTERVAL)) || 5);
    const theme = get(THEME_KEY) || "dark";
    const palette = THEMES[theme] || THEMES.dark;

    const cardStyle = {
      backgroundColor: palette.cardBg,
      borderRadius: "14px",
      padding: "16px",
      marginBottom: "14px",
      border: `1px solid ${palette.border}`,
      display: "flex",
      flexDirection: "column",
      gap: "12px",
    };
    const fieldStyle = { display: "flex", flexDirection: "column", gap: "6px", width: "100%", minWidth: "0", overflow: "hidden" };
    const fieldLabelStyle = { color: palette.text, fontSize: "13px", fontWeight: "600" };
    const inputStyle = {
      backgroundColor: palette.inputBg,
      color: palette.text,
      border: `1px solid ${palette.border}`,
      borderRadius: "10px",
      padding: "10px 12px",
      fontSize: "14px",
      height: "42px",
      width: "100%",
      maxWidth: "100%",
      minWidth: "0",
      boxSizing: "border-box",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    };
    const buttonStyle = {
      fontSize: "14px",
      height: "40px",
      borderRadius: "10px",
      backgroundColor: palette.primary,
      color: palette.primaryText,
      fontWeight: "bold",
    };
    const topStyle = { fontSize: "12px", height: "26px", borderRadius: "8px", background: "#3ddc84", color: "black", padding: "0 10px" };
    const miniButtonStyle = { fontSize: "12px", height: "26px", borderRadius: "8px", background: palette.secBtnBg, color: palette.secBtnText, margin: "0 2px", padding: "0 8px" };
    const removeStyle = { fontSize: "12px", height: "26px", borderRadius: "8px", background: "#ef4444", color: "white", margin: "0 2px", padding: "0 8px" };
    const prevNextStyle = { fontSize: "12px", height: "28px", borderRadius: "8px", background: palette.secBtnBg, color: palette.secBtnText, padding: "0 12px" };
    const headingStyle = { fontSize: "15px", fontWeight: "600", color: palette.text };
    const sectionTitleStyle = { fontSize: "14px", fontWeight: "600", color: palette.accent };
    const hintStyle = { fontSize: "12px", lineHeight: "16px", color: palette.hint };
    const errorStyle = { fontSize: "12px", color: RED };
    const rowStyle = { display: "flex", flexDirection: "column", gap: "8px", padding: "8px 0", borderBottom: `1px solid ${palette.border}` };
    const toggleRowStyle = { display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: "10px" };
    const favRowStyle = { display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: "10px" };
    const favItemCardStyle = { display: "flex", flexDirection: "column", gap: "8px", padding: "10px", backgroundColor: palette.inputBg, borderRadius: "10px", border: `1px solid ${palette.border}` };
    const favTitleStyle = { fontSize: "13px", fontWeight: "600", color: palette.favGold, wordBreak: "break-word" };
    const favActionsStyle = { display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "flex-end" };
    const paginationStyle = { display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "center", padding: "10px 0" };
    const paginationTextStyle = { fontSize: "12px", color: palette.hint, padding: "0 10px" };
    const tabBarStyle = { display: "flex", flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginBottom: "14px" };
    const pillsBarStyle = { display: "flex", flexDirection: "row", flexWrap: "wrap", alignItems: "center" };

    const Heading = (msgid) => Text({ style: headingStyle, bold: true }, gettext(msgid));
    const Subheading = (text) => Text({ style: sectionTitleStyle, bold: true }, text);
    const Hint = (text) => Text({ style: hintStyle, paragraph: true }, text);
    const ErrorText = (text) => Text({ style: errorStyle }, text);
    const FieldLabel = (text) => Text({ style: fieldLabelStyle, bold: true }, text);

    const Field = (name, value, onChange) =>
      View({ style: fieldStyle }, [FieldLabel(name), TextInput({ value, style: inputStyle, onChange })]);
    // The Zepp Select shows the value stored under settingsKey (it drops `value`), so the current
    // value (or the default) is written first; writing only on a difference keeps build() stable.
    const Choice = (name, key, value, options, onChange) => {
      if (store.getItem(key) !== value) store.setItem(key, value);
      return View({ style: { ...fieldStyle, gap: "16px" } }, [
        FieldLabel(name),
        Select({ settingsKey: key, options, onChange, style: { width: "100%", select: { color: palette.text } } }),
      ]);
    };
    const Switch = (name, value, onChange) =>
      View({ style: toggleRowStyle }, [FieldLabel(name), Toggle({ value, onChange })]);

    const saveEntities = (list) => store.setItem(SETTING.ENTITY_LIST, JSON.stringify(list));
    const saveFavorites = (list) => store.setItem(SETTING.FAVORITES, JSON.stringify(list));
    const favorites = readList(get(SETTING.FAVORITES));
    const entities = readEntities(get(SETTING.ENTITY_LIST));

    // Tab buttons bar
    const tabDefs = [
      { id: "access", label: "Access" },
      { id: "favorites", label: "Favorites" },
      { id: "entities", label: "Entities" },
      { id: "areas", label: "Areas" },
      { id: "energy", label: "Energy" },
    ];

    const tabButtons = View({ style: tabBarStyle }, [
      ...tabDefs.map((t) => {
        const isTabActive = activeTab === t.id;
        return Button({
          label: gettext(t.label),
          style: {
            fontSize: "12px",
            height: "32px",
            borderRadius: "8px",
            padding: "0 8px",
            margin: "2px",
            backgroundColor: isTabActive ? palette.primary : palette.secBtnBg,
            color: isTabActive ? palette.primaryText : palette.secBtnText,
            fontWeight: isTabActive ? "bold" : "normal",
          },
          onClick: () => store.setItem(TAB_KEY, t.id),
        });
      }),
    ]);

    // Content for Tab 1: Access
    const renderAccessTab = () => {
      const last = parseJson(get(SETTING.LAST_SYNC), null);
      const lastOk = !!(last && last.ok);
      const lastText = !last
        ? gettext("No sync yet")
        : lastOk
          ? `${gettext("Last sync")}: ${new Date(last.time).toLocaleString()}`
          : `${gettext("Last sync failed")}: ${last.error || ""}`;

      return [
        View({ style: cardStyle }, [
          Heading("Access"),
          Choice(gettext("Theme"), THEME_KEY, theme === "light" ? "light" : "dark", [
            { name: gettext("Dark"), value: "dark" },
            { name: gettext("Light"), value: "light" },
          ], (value) => store.setItem(THEME_KEY, value)),
          Field(gettext("IPLocal"), get(SETTING.LOCAL_URL), (raw) => store.setItem(SETTING.LOCAL_URL, raw.trim())),
          Hint(gettext("e.g. http://homeassistant.local:8123/")),
          Field(gettext("IPExternal"), get(SETTING.EXTERNAL_URL), (raw) => store.setItem(SETTING.EXTERNAL_URL, raw.trim())),
          Hint(gettext("e.g. https://example.com/")),
          // Só o final do token aparece: a chave não fica exposta e o campo não estoura a largura.
          Field(gettext("LongToken"), maskSecret(get(SETTING.TOKEN)), (raw) => {
            const next = tokenFromInput(raw, get(SETTING.TOKEN));
            if (next) store.setItem(SETTING.TOKEN, next);
          }),
          Hint(gettext("FromProfile")),
          Button({
            label: gettext("Refresh entities"),
            style: buttonStyle,
            onClick: () => store.setItem(SETTING.REFRESH_ENTITIES, String(Date.now())),
          }),
          Hint(gettext("Loads your entities from Home Assistant. Your choices are kept.")),
          ...statusLine(store, hintStyle, errorStyle),
        ]),
        ...(FEATURES.directWifi
          ? [
              View({ style: cardStyle }, [
                Heading("Connection"),
                Choice(
                  gettext("Requests to Home Assistant go through"),
                  SETTING.CONNECTION_MODE,
                  normalizeConnectionMode(get(SETTING.CONNECTION_MODE)),
                  CONNECTION_MODES.map((m) => ({ name: gettext(CONNECTION_LABELS[m]), value: m })),
                  (value) => store.setItem(SETTING.CONNECTION_MODE, normalizeConnectionMode(value))
                ),
                Hint(gettext("Wi-Fi modes copy the Home Assistant address and token to the watch.")),
                Hint(gettext("Zepp does not document Wi-Fi requests on the watch; if they fail, choose Phone only.")),
                Hint(gettext("The watch applies the change the next time the app opens with the phone connected.")),
              ]),
            ]
          : []),
        View({ style: cardStyle }, [
          Heading("Health data sync"),
          Choice(
            gettext("Send health data to"),
            SETTING.SENSOR_MODE,
            mode,
            SENSOR_MODES.map((m) => ({ name: gettext(MODE_LABELS[m]), value: m })),
            (value) => store.setItem(SETTING.SENSOR_MODE, value)
          ),
          ...(mode !== "none"
            ? [
                Choice(
                  gettext("Sync every"),
                  SETTING.SYNC_INTERVAL,
                  interval,
                  // A saved interval outside the list stays selectable, or the box would be empty.
                  [...new Set([...SYNC_INTERVALS.map(String), interval])].map((m) => ({ name: `${m} min`, value: m })),
                  (value) => store.setItem(SETTING.SYNC_INTERVAL, value)
                ),
              ]
            : []),
          ...(mode === "zepp2hass"
            ? [
                Field(gettext("zepp2hass webhook URL"), get(SETTING.ZEPP2HASS_URL), (raw) => {
                  const url = raw.trim();
                  saveChecked(store, "zepp2hass", SETTING.ZEPP2HASS_URL, isHttpUrl(url) ? url : null, gettext("Must start with http:// or https://"));
                }),
                ...(errors.zepp2hass ? [ErrorText(errors.zepp2hass)] : []),
              ]
            : []),
          ...(mode === "mobile_app"
            ? [
                Button({
                  label: gettext("Register in Home Assistant"),
                  style: buttonStyle,
                  onClick: () => store.setItem(SETTING.REGISTER_REQUEST, String(Date.now())),
                }),
                Hint(parseJson(get(SETTING.MOBILE_APP), null) ? gettext("Registered in Home Assistant") : gettext("Not registered yet")),
              ]
            : []),
          Text({ style: lastOk || !last ? hintStyle : errorStyle }, lastText),
        ]),
        View({ style: cardStyle }, [
          Heading("Sleep as Android"),
          Hint(gettext("Needs the Home Assistant Companion app on the phone and the sleep_as_android integration.")),
          Field(gettext("Notify service"), get(SETTING.SAA_NOTIFY_SERVICE), (raw) => {
            const service = normalizeNotifyService(raw);
            saveChecked(store, "saaNotify", SETTING.SAA_NOTIFY_SERVICE, service, gettext("Letters, digits and _ only, e.g. mobile_app_pixel_8"));
          }),
          ...(errors.saaNotify ? [ErrorText(errors.saaNotify)] : []),
          Field(gettext("Status entity"), get(SETTING.SAA_STATUS_ENTITY), (raw) => {
            const entity = normalizeStatusEntity(raw);
            saveChecked(store, "saaStatus", SETTING.SAA_STATUS_ENTITY, entity, gettext("Entity id like sensor.sleep_as_android, or empty"));
          }),
          ...(errors.saaStatus ? [ErrorText(errors.saaStatus)] : []),
        ]),
      ];
    };

    // Content for Tab 2: Favorites
    const renderFavoritesTab = () => {
      const favoriteRows = favorites.map((favId) => {
        const entity = entities.find((e) => e.key === favId);
        const title = entity ? entity.title : favId;
        return View({ style: favItemCardStyle }, [
          Text({ style: favTitleStyle }, `★ ${title} (${favId})`),
          View({ style: favActionsStyle }, [
            Button({
              label: "↑",
              style: miniButtonStyle,
              onClick: () => saveFavorites(moveFavorite(readList(get(SETTING.FAVORITES)), favId, -1)),
            }),
            Button({
              label: "↓",
              style: miniButtonStyle,
              onClick: () => saveFavorites(moveFavorite(readList(get(SETTING.FAVORITES)), favId, 1)),
            }),
            Button({
              label: gettext("Remove"),
              style: removeStyle,
              onClick: () => saveFavorites(setFavorite(readList(get(SETTING.FAVORITES)), favId, false)),
            }),
          ]),
        ]);
      });

      return [
        View({ style: cardStyle }, [
          Heading("Favorites"),
          Hint(gettext("QuickAccessHint")),
          ...(favorites.length === 0 ? [Hint(gettext("NoFavoritesHint"))] : []),
          ...favoriteRows,
        ]),
        View({ style: cardStyle }, [
          Heading("Light colors"),
          Field(gettext("Favorite colors"), get(SETTING.COLOR_FAVORITES) || DEFAULT_COLOR_FAVORITES, (raw) =>
            store.setItem(SETTING.COLOR_FAVORITES, raw.trim())
          ),
          Hint(gettext("Up to 8, the same for every light, like 2700K or #FF6E54.")),
          Switch(gettext("Color disc on the watch"), get(SETTING.COLOR_WHEEL) !== "false", (on) =>
            store.setItem(SETTING.COLOR_WHEEL, String(!!on))
          ),
        ]),
      ];
    };

    // Content for Tab 3: Entities
    const renderEntitiesTab = () => {
      const filterFav = get(FILTER_FAV_KEY) === "true";
      const typeFilter = get(TYPE_FILTER_KEY) || "interactive";
      const filterText = get(FILTER_KEY);

      const shown = filterEntities(entities, {
        search: filterText,
        type: typeFilter,
        onlyFavorites: filterFav,
        favorites,
      });

      const pageIndex = Number(get(PAGE_KEY)) || 0;
      const { items: pageItems, page, totalPages } = paginate(shown, pageIndex, PAGE_SIZE);

      const pillStyle = (t) => ({
        fontSize: "12px",
        height: "28px",
        borderRadius: "8px",
        padding: "0 10px",
        marginRight: "6px",
        backgroundColor: typeFilter === t ? palette.primary : palette.secBtnBg,
        color: typeFilter === t ? palette.primaryText : palette.secBtnText,
        fontWeight: typeFilter === t ? "bold" : "normal",
      });

      const rows = pageItems.map((item) =>
        View({ style: rowStyle }, [
          Switch(`${item.title} (${item.key})`, item.value === true, (on) =>
            saveEntities(setEnabled(readEntities(get(SETTING.ENTITY_LIST)), item.key, on))
          ),
          View({ style: favRowStyle }, [
            Switch(`★ ${gettext("Favorite")}`, favorites.includes(item.key), (on) =>
              saveFavorites(setFavorite(readList(get(SETTING.FAVORITES)), item.key, on))
            ),
            Button({
              label: gettext("Top"),
              style: topStyle,
              onClick: () => saveEntities(moveToTop(readEntities(get(SETTING.ENTITY_LIST)), item.key)),
            }),
          ]),
        ])
      );

      const paginationControls =
        totalPages > 1
          ? [
              View({ style: paginationStyle }, [
                Button({
                  label: gettext("Prev"),
                  style: prevNextStyle,
                  onClick: () => store.setItem(PAGE_KEY, String(Math.max(0, page - 1))),
                }),
                Text({ style: paginationTextStyle }, `${page + 1} / ${totalPages} (${shown.length})`),
                Button({
                  label: gettext("Next"),
                  style: prevNextStyle,
                  onClick: () => store.setItem(PAGE_KEY, String(Math.min(totalPages - 1, page + 1))),
                }),
              ]),
            ]
          : [];

      return [
        View({ style: cardStyle }, [
          Heading("Entities"),
          Hint(gettext("SearchEntities")),
          Field(gettext("Filter"), get(FILTER_KEY), (raw) => {
            store.setItem(FILTER_KEY, raw);
            store.setItem(PAGE_KEY, "0");
          }),
          View({ style: pillsBarStyle }, [
            Button({
              label: gettext("Interactive"),
              style: pillStyle("interactive"),
              onClick: () => {
                store.setItem(TYPE_FILTER_KEY, "interactive");
                store.setItem(PAGE_KEY, "0");
              },
            }),
            Button({
              label: gettext("Sensors"),
              style: pillStyle("sensors"),
              onClick: () => {
                store.setItem(TYPE_FILTER_KEY, "sensors");
                store.setItem(PAGE_KEY, "0");
              },
            }),
            Button({
              label: gettext("All"),
              style: pillStyle("all"),
              onClick: () => {
                store.setItem(TYPE_FILTER_KEY, "all");
                store.setItem(PAGE_KEY, "0");
              },
            }),
          ]),
          Switch(gettext("Show only favorites"), filterFav, (on) => {
            store.setItem(FILTER_FAV_KEY, String(on));
            store.setItem(PAGE_KEY, "0");
          }),
          ...(entities.length === 0 ? [Hint(gettext("Tap Refresh entities to load them from Home Assistant."))] : []),
          ...(entities.length > 0 && shown.length === 0 ? [Hint(gettext("No entity matches the filter."))] : []),
          ...rows,
          ...paginationControls,
        ]),
      ];
    };

    // Content for Tab 4: Areas
    const renderAreasTab = () => {
      const areaGroups = groupByArea(entities);

      if (areaGroups.length === 0) {
        return [
          View({ style: cardStyle }, [
            Heading("Areas"),
            Hint(gettext("No areas found. Tap Refresh entities to load them.")),
          ]),
        ];
      }

      // A row per area name and a row per entity: a large install (many areas, many entities each)
      // pages instead of building one settings page with hundreds of toggles.
      const rowsList = [];
      areaGroups.forEach((group) => {
        rowsList.push({ kind: "area", group });
        group.entities.forEach((item) => rowsList.push({ kind: "entity", item }));
      });
      const { items: pageRows, page, totalPages } = paginate(rowsList, Number(get(AREA_PAGE_KEY)) || 0, AREA_PAGE_SIZE);

      const areaRows = pageRows.map((row) =>
        row.kind === "area"
          ? Subheading(`📍 ${row.group.name} (${row.group.entities.length})`)
          : View({ style: rowStyle }, [
              Switch(`${row.item.title} (${row.item.key})`, row.item.value === true, (on) =>
                saveEntities(setEnabled(readEntities(get(SETTING.ENTITY_LIST)), row.item.key, on))
              ),
            ])
      );

      const areaPagination =
        totalPages > 1
          ? [
              View({ style: paginationStyle }, [
                Button({
                  label: gettext("Prev"),
                  style: prevNextStyle,
                  onClick: () => store.setItem(AREA_PAGE_KEY, String(Math.max(0, page - 1))),
                }),
                Text({ style: paginationTextStyle }, `${page + 1} / ${totalPages}`),
                Button({
                  label: gettext("Next"),
                  style: prevNextStyle,
                  onClick: () => store.setItem(AREA_PAGE_KEY, String(Math.min(totalPages - 1, page + 1))),
                }),
              ]),
            ]
          : [];

      return [
        View({ style: cardStyle }, [
          Heading("Areas"),
          Hint(gettext("Grouped by area from Home Assistant")),
        ]),
        ...areaRows,
        ...areaPagination,
      ];
    };

    // Content for Tab 5: Energy
    const renderEnergyTab = () => {
      const energyGroups = groupByEnergy(entities);
      const categories = [
        { key: "electricity", icon: "⚡", title: "Electricity" },
        { key: "water", icon: "💧", title: "Water" },
        { key: "gas", icon: "🔥", title: "Gas" },
        { key: "other", icon: "📊", title: "Other" },
      ];
      const totalEnergy = Object.values(energyGroups).reduce((acc, list) => acc + list.length, 0);

      if (totalEnergy === 0) {
        return [
          View({ style: cardStyle }, [
            Heading("Energy"),
            Hint(gettext("No energy sensors found. Tap Refresh entities to load them.")),
          ]),
        ];
      }

      return [
        View({ style: cardStyle }, [
          Heading("Energy"),
          Hint(gettext("Energy and resource sensors")),
        ]),
        ...categories.filter((cat) => energyGroups[cat.key].length > 0).map((cat) =>
          View({ style: cardStyle }, [
            Subheading(`${cat.icon} ${gettext(cat.title)} (${energyGroups[cat.key].length})`),
            ...energyGroups[cat.key].map((item) =>
              View({ style: rowStyle }, [
                Switch(`${item.title} (${item.key})`, item.value === true, (on) =>
                  saveEntities(setEnabled(readEntities(get(SETTING.ENTITY_LIST)), item.key, on))
                ),
              ])
            ),
          ])
        ),
      ];
    };

    let tabContent = [];
    if (activeTab === "access") {
      tabContent = renderAccessTab();
    } else if (activeTab === "favorites") {
      tabContent = renderFavoritesTab();
    } else if (activeTab === "entities") {
      tabContent = renderEntitiesTab();
    } else if (activeTab === "areas") {
      tabContent = renderAreasTab();
    } else if (activeTab === "energy") {
      tabContent = renderEnergyTab();
    }

    // A word wider than the phone (URL, entity id, error text) makes the whole page scroll sideways and
    // show a white strip: the root is exactly the screen's width and every text inside it wraps.
    const pageStyle = {
      padding: "12px 16px",
      backgroundColor: palette.bg,
      minHeight: "100vh",
      width: "100%",
      maxWidth: "100vw",
      boxSizing: "border-box",
      overflowX: "hidden",
      wordBreak: "break-word",
      overflowWrap: "break-word",
    };
    return View({ style: pageStyle }, [
      tabButtons,
      ...tabContent,
      // Which package is installed (API level and version), to tell the 1.0, 3.6 and 4.0 builds apart.
      Text({ style: hintStyle }, buildLabel()),
    ]);
  },
});
