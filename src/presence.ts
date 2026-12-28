/** 把排班挂到宿主上：日历里每天的标记（nt.marks）、给别的插件/小组件的卡片（nt.cards）、左栏的今天班次（nt.sidebar）。
 * 只写和现况不一样的部分，几次写入合起来每分钟远低于 60 次的上限。主页面、后台都调这里。 */
import type { Card, SidebarContent } from "@nexttodo/plugin";
import {
  addDays,
  lookOf,
  markText,
  monthKeyOf,
  readRota,
  readShifts,
  shiftByName,
  shiftsOnDate,
  toMonth,
  ymd,
  parse,
  type Rota,
  type Shift,
} from "./schedule";
import {
  kindOf,
  placeKeyOf,
  readCache as readWeatherCache,
  readPlace as readWeatherPlace,
  weatherGlyph,
  weatherText,
  weatherTint,
} from "./weather";

/** 插件页在 plugin.json 里的 id。 */
export const PAGE_ID = "shift";
/** 卡片的内部名字（同一插件最多 8 张）。 */
export const CARD_NAME = "shift";

/** 标记覆盖的日子：过去 45 天到未来 420 天，够看一年多的班表，也远低于每插件 2000 天的上限。 */
const MARK_PAST = 45;
const MARK_FUTURE = 420;
/** 一次 nt.marks.set 最多 1000 天，分批写稳妥些。 */
const MARK_BATCH = 500;

const lang = (): "zh" | "en" => (nt.context.language === "en" ? "en" : "zh");
const WEEK_ZH = ["日", "一", "二", "三", "四", "五", "六"];
const WEEK_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function clip(text: string, max: number): string {
  return [...text].slice(0, max).join("");
}

/** 读某些月份的数据：key 是存存储用的月键。 */
async function loadMonths(keys: string[]): Promise<Map<string, ReturnType<typeof toMonth>>> {
  const unique = [...new Set(keys)];
  const raw = await Promise.all(unique.map((key) => nt.storage.get(key)));
  return new Map(unique.map((key, i) => [key, toMonth(raw[i])] as const));
}

function clockText(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** 读取和“接下来”顶部相同的未来七天数据，供卡片画出同一组内容。 */
async function nextWeek(shifts: Shift[], rota: Rota) {
  const today = ymd(new Date());
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const key = (date: string) => monthKeyOf(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1);
  const [months, place, cache] = await Promise.all([
    loadMonths(dates.map(key)),
    readWeatherPlace(),
    readWeatherCache(),
  ]);
  const useWx = !!(place && cache && cache.key === placeKeyOf(place) && cache.days.length);
  const wxByDate = new Map(useWx && cache ? cache.days.map((d) => [d.date, d] as const) : []);
  return {
    today,
    dates,
    place,
    cache,
    useWx,
    entries: dates.map((date) => {
      const names = shiftsOnDate(date, months.get(key(date)) ?? {}, rota);
      const name = names[0] ?? null;
      return {
        date,
        day: parse(date),
        names,
        name,
        look: lookOf(shiftByName(shifts, name ?? undefined)),
        weather: wxByDate.get(date),
      };
    }),
  };
}

/** 日历里每天的标记：只标存储里排过的日子（没有排过的日子不标，免得整张日历都是推算的班）。 */
export async function syncMarks(shifts: Shift[]): Promise<void> {
  const today = ymd(new Date());
  const start = addDays(today, -MARK_PAST);
  const end = addDays(today, MARK_FUTURE);

  // 要标的日子从各月的数据算：一次把这个范围跨到的月份读出来
  const keys: string[] = [];
  const last = new Date(Number(end.slice(0, 4)), Number(end.slice(5, 7)) - 1, 1);
  for (let d = new Date(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, 1); d <= last; d.setMonth(d.getMonth() + 1)) {
    keys.push(monthKeyOf(d.getFullYear(), d.getMonth()));
  }
  const months = await loadMonths(keys);

  const desired = new Map<string, { text: string; color: ReturnType<typeof lookOf>["mark"] }>();
  for (const data of months.values()) {
    for (const [day, names] of Object.entries(data)) {
      if (day < start || day > end) continue;
      if (!Array.isArray(names) || typeof names[0] !== "string" || !names[0]) continue;
      const name = names[0];
      const text = markText(name);
      if (text) desired.set(day, { text, color: lookOf(shiftByName(shifts, name)).mark });
    }
  }

  // 现况：先问全时间的（好把窗口外旧的清掉），读不到就只问窗口里的
  let existing: { day: string; mark: { text: string; color: string } }[];
  try {
    existing = await nt.marks.list("1970-01-01", "2099-12-31");
  } catch {
    existing = await nt.marks.list(start, end);
  }

  const have = new Map<string, { text: string; color: string }>();
  for (const item of existing) have.set(item.day, item.mark);
  const changes: Record<string, { text: string; color: string } | null> = {};
  for (const [day, mark] of have) {
    const want = desired.get(day);
    if (!want) changes[day] = null;
    else if (want.text !== mark.text || want.color !== mark.color) changes[day] = want;
  }
  for (const [day, want] of desired) {
    if (!have.has(day)) changes[day] = want;
  }
  const entries = Object.entries(changes);
  if (!entries.length) return;
  for (let i = 0; i < entries.length; i += MARK_BATCH) {
    await nt.marks.set(Object.fromEntries(entries.slice(i, i + MARK_BATCH)) as never);
  }
}

/** 发布和“接下来”顶部一致的七天卡片，给别的插件页面、菜单栏小窗和小组件画。 */
async function syncCard(shifts: Shift[], rota: Rota): Promise<void> {
  const week = await nextWeek(shifts, rota);
  const en = lang() === "en";
  let desired: Card | null = null;
  {
    const title = week.useWx && week.place
      ? (en ? `${week.place.name} · Next 7 days` : `${week.place.name} · 未来一周`)
      : en ? "Shifts · Next 7 days" : "排班 · 未来一周";
    const updated = week.useWx && week.cache ? `${en ? "Updated" : "更新"} ${clockText(week.cache.fetchedAt)}` : "";
    const icon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.6" fill="currentColor" stroke="none"/></svg>`;
    const days = week.entries.map((entry, index) => {
      const weather = entry.weather;
      const weatherHtml = week.useWx
        ? weather
          ? `<div class="sc-wx"><span class="sc-glyph" style="color: ${esc(weatherTint(kindOf(weather.code)))}">${weatherGlyph(kindOf(weather.code))}</span><span class="sc-wtext">${esc(weatherText(weather.code, en ? "en" : "zh"))}</span><span class="sc-temp">${Math.round(weather.tmin)}°~${Math.round(weather.tmax)}°</span></div>`
          : `<div class="sc-wx"><span class="sc-glyph"></span><span class="sc-wtext">—</span><span class="sc-temp">—</span></div>`
        : "";
      const shift = entry.name ?? "—";
      const titleAttr = entry.names.length > 1 ? ` title="${esc(entry.names.join(" / "))}"` : "";
      return (
        `<div class="sc-day${index === 0 ? " today" : ""}">` +
        `<span class="sc-wd">${esc(en ? WEEK_EN[entry.day.getDay()] : WEEK_ZH[entry.day.getDay()])}</span>` +
        `<span class="sc-num">${entry.day.getDate()}</span>` +
        weatherHtml +
        `<span class="sc-shift${entry.name ? "" : " off"}" style="--tone: ${esc(entry.look.dot)}"${titleAttr}>${esc(shift)}</span>` +
        `</div>`
      );
    }).join("");
    const todayText = week.entries[0]?.name ?? "—";
    const summary = week.entries.map((entry, index) => {
      const label = index === 0 ? (en ? "Today" : "今天") : index === 1 ? (en ? "Tomorrow" : "明天") : `${en ? WEEK_EN[entry.day.getDay()] : `周${WEEK_ZH[entry.day.getDay()]}`} ${entry.day.getDate()}`;
      return `${label}: ${entry.name ?? "—"}`;
    }).join(en ? " · " : " · ");
    const html =
      `<div class="sc">` +
      `<div class="sc-head"><span class="sc-icon">${icon}</span><span class="sc-title">${esc(title)}</span>${updated ? `<span class="sc-upd">${esc(updated)}</span>` : ""}</div>` +
      `<div class="sc-days">${days}</div>` +
      `</div>`;
    desired = {
      title,
      value: clip(todayText, 12),
      text: clip(summary, 200),
      html,
    };
  }
  const have = (await nt.cards.list()).find((c) => c.name === CARD_NAME)?.card ?? null;
  if (!desired) {
    if (have) await nt.cards.set(CARD_NAME, null);
    return;
  }
  const same =
    have &&
    have.title === desired.title &&
    have.text === desired.text &&
    (have.value ?? "") === (desired.value ?? "") &&
    (have.html ?? "") === (desired.html ?? "") &&
    have.progress === desired.progress;
  if (!same) await nt.cards.set(CARD_NAME, desired);
}

/** 左栏里插件那一项：只在右边写今天什么班，不再展开未来几天。 */
async function syncSidebar(rota: Rota): Promise<void> {
  const today = ymd(new Date());
  const key = monthKeyOf(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1);
  const month = toMonth(await nt.storage.get(key));
  const todayName = shiftsOnDate(today, month, rota)[0] ?? null;
  const desired: SidebarContent | null = todayName ? { value: clip(todayName, 12) } : null;

  let have: SidebarContent | null = null;
  try {
    have = await nt.sidebar.get(PAGE_ID);
  } catch {
    have = null;
  }
  const normalize = (v: SidebarContent | null) =>
    JSON.stringify(v ? { value: v.value ?? null, items: v.items ?? [] } : null);
  if (normalize(have) === normalize(desired)) return;
  await nt.sidebar.set(PAGE_ID, desired);
}

/** 重算并写下标记、卡片、左栏；任何一项失败都不拖累别的。 */
async function syncPresenceOnce(): Promise<void> {
  const [shifts, rota] = await Promise.all([readShifts(), readRota()]);
  const results = await Promise.allSettled([syncMarks(shifts), syncCard(shifts, rota), syncSidebar(rota)]);
  for (const r of results) if (r.status === "rejected") console.warn("[shift-calendar] presence sync failed", r.reason);
}

/** 同一设备上的多处事件可能同时要求刷新，合并成一次读写，避免重复消耗宿主写入额度。 */
let presenceRun: Promise<void> | null = null;

export function syncPresence(): Promise<void> {
  if (presenceRun) return presenceRun;
  presenceRun = syncPresenceOnce().finally(() => {
    presenceRun = null;
  });
  return presenceRun;
}
