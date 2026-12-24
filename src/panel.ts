import "./panel.css";
import {
  addDays,
  dayLabel,
  lookOf,
  parse,
  readMonthOf,
  readRota,
  readShifts,
  shiftByName,
  shiftsOnDate,
  toMonth,
  ymd,
  type MonthData,
} from "./schedule";
import {
  kindOf,
  placeKeyOf,
  readCache as readWeatherCache,
  readPlace as readWeatherPlace,
  weatherGlyph,
  weatherText,
  weatherTint,
  type WeatherDay,
} from "./weather";

/** 面板三处：
 * - 「接下来」顶部（week）：一周七天的周条，每列是 周几 / 日期 / 天气（选了城市才有）/ 当天班次胶囊；
 * - 桌面菜单栏小窗（week-tray）：一行「今天：X · 明天：Y」；
 * - 日历下方（week-calendar）：日历里选中那天的班次。 */

const root = document.querySelector<HTMLElement>("#week")!;

const lang = (): "zh" | "en" => (nt.context.language === "en" ? "en" : "zh");

const WEEK_ZH = ["日", "一", "二", "三", "四", "五", "六"];
const WEEK_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function el(tag: string, cls?: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function clockText(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** 月键 → 月份数据（一次读齐周条跨到的月份）。 */
async function loadMonths(dates: string[]): Promise<Map<string, MonthData>> {
  const keyOf = (date: string) => `d${date.slice(0, 4)}-${date.slice(5, 7)}`;
  const unique = [...new Set(dates.map(keyOf))];
  const raw = await Promise.all(unique.map((key) => nt.storage.get(key)));
  return new Map(unique.map((key, i) => [key, toMonth(raw[i])] as const));
}

const keyOfDate = (date: string) => `d${date.slice(0, 4)}-${date.slice(5, 7)}`;

/** 「接下来」顶部：一周周条。 */
async function renderWeek() {
  const en = lang() === "en";
  const today = ymd(new Date());
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i));

  const [shifts, rota, months, place, cache] = await Promise.all([
    readShifts(),
    readRota(),
    loadMonths(dates),
    readWeatherPlace(),
    readWeatherCache(),
  ]);
  const useWx = !!(place && cache && cache.key === placeKeyOf(place) && cache.days.length);
  const wxByDate = new Map<string, WeatherDay>(useWx && cache ? cache.days.map((d) => [d.date, d] as const) : []);

  const card = el("div", "wk-card");

  // 头部：日历图标 + 城市·未来一周（没选城市就是排班·未来一周）+ 更新时间
  const head = el("div", "wk-head");
  const ic = el("span", "wk-ic");
  ic.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.6" fill="currentColor" stroke="none"/></svg>`;
  const title = el("span", "wk-title", useWx && place ? (en ? `${place.name} · Next 7 days` : `${place.name} · 未来一周`) : en ? "Shifts · Next 7 days" : "排班 · 未来一周");
  head.append(ic, title);
  if (useWx && cache) head.append(el("span", "wk-upd", `${en ? "Updated" : "更新"} ${clockText(cache.fetchedAt)}`));
  card.append(head);

  const strip = el("div", "wk-days");
  for (const date of dates) {
    const d = parse(date);
    const col = el("div", "wk-d" + (date === today ? " today" : ""));
    col.append(el("div", "wk-wd", en ? WEEK_EN[d.getDay()] : WEEK_ZH[d.getDay()]), el("div", "wk-num", String(d.getDate())));

    if (useWx) {
      const wx = wxByDate.get(date);
      const box = el("div", "wk-wx");
      if (wx) {
        const kind = kindOf(wx.code);
        const glyph = el("span", "wk-glyph");
        glyph.style.color = weatherTint(kind);
        glyph.innerHTML = weatherGlyph(kind);
        box.append(glyph, el("div", "wk-wtext", weatherText(wx.code, en ? "en" : "zh")), el("div", "wk-temp", `${Math.round(wx.tmin)}°~${Math.round(wx.tmax)}°`));
      } else {
        box.append(el("span", "wk-glyph"), el("div", "wk-wtext", "—"), el("div", "wk-temp", "—"));
      }
      col.append(box);
    }

    const names = shiftsOnDate(date, months.get(keyOfDate(date)) ?? {}, rota);
    const name = names[0];
    if (name) {
      const chip = el("div", "wk-shift", name);
      chip.style.setProperty("--tone", lookOf(shiftByName(shifts, name)).dot);
      if (names.length > 1) chip.title = names.join(" / ");
      col.append(chip);
    } else {
      col.append(el("div", "wk-shift off", "—"));
    }
    strip.append(col);
  }
  card.append(strip);
  root.replaceChildren(card);
}

/** 小窗和日历下方的单行文字。 */
function drawLine(text: string) {
  const en = lang() === "en";
  const card = el("div", "week-line");
  const labelEl = el("div", "week-label", en ? "Shift calendar" : "排班日历");
  const textEl = el("div", "week-text", text);
  card.append(labelEl, textEl);
  root.replaceChildren(card);
}

async function renderCompact(id: string) {
  const en = lang() === "en";
  const today = ymd(new Date());
  if (id === "week-calendar") {
    // 日历里的面板：context.view 带着当前看的是月/周/年/时间轴，以及选中的日子
    const view = nt.context.view;
    const date = view && "date" in view && typeof view.date === "string" && view.date ? view.date : today;
    const [rota, month] = await Promise.all([readRota(), readMonthOf(date)]);
    const names = shiftsOnDate(date, month, rota);
    const shown = names.length ? names.join(" / ") : en ? "No shift" : "没排班";
    drawLine(en ? `${dayLabel(date, "en")}: ${shown}` : `${dayLabel(date, "zh")}：${shown}`);
    return;
  }
  const tomorrow = addDays(today, 1);
  const [rota, mToday, mTomorrow] = await Promise.all([readRota(), readMonthOf(today), readMonthOf(tomorrow)]);
  const a = shiftsOnDate(today, mToday, rota);
  const b = shiftsOnDate(tomorrow, mTomorrow, rota);
  const at = a.length ? a.join(" / ") : "—";
  const bt = b.length ? b.join(" / ") : "—";
  drawLine(en ? `Today: ${at} · Tomorrow: ${bt}` : `今天：${at} · 明天：${bt}`);
}

async function render() {
  try {
    const id = nt.context.id ?? "";
    if (id === "week") await renderWeek();
    else await renderCompact(id);
  } catch {
    /* 读不到数据时保持上一屏，别让面板出错 */
  }
}

void render();
setInterval(() => void render(), 60 * 1000);
nt.on("context", () => void render());
nt.on("data", () => void render());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void render();
});