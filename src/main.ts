import "./style.css";
import { applyReminderDiff, buildReminderPlan, diffReminders, knownReminders } from "./reminder-plan";
import type { ScheduledReminder } from "./reminder-plan";
import {
  CARD_SHADOW,
  CHECK_SHADOW,
  COLOR_PRESETS,
  DEFAULT_CUSTOM_COLOR,
  HUE_GRADIENT,
  KNOB_BORDER,
  KNOB_SHADOW,
  OVERLAY_BG,
  RAINBOW_GRADIENT,
  SV_OVERLAY_IMAGE,
  hexToRgb,
  hsvToRgb,
  inkFor,
  normalizeHex,
  rgbToHex,
  rgbToHsv,
} from "./colors";
import {
  DEFAULT_ORDER,
  DAY_KEY,
  MAX_SHIFTS,
  MONTH_KEY,
  PRESETS,
  TONES,
  cleanShift,
  diffDays,
  mod,
  monthKeyOf,
  pad,
  parse,
  parseReminder,
  parseRota,
  parseShifts,
  rotaShift as rotaShiftOf,
  ymd,
  type MonthData,
  type Reminder,
  type Rota,
  type Shift,
  type Tone,
} from "./schedule";
import { syncPresence } from "./presence";
import {
  lookupCities,
  readPlace as readWeatherPlace,
  refreshWeather,
  reverseGeocode,
  type CityResult,
  type WeatherPlace,
} from "./weather";

/** 最多保留多少个月份数据参与改名迁移（存储写限速 60 次/分钟）。 */
const MONTHS_RENAME_LIMIT = 36;

const STRINGS = {
  zh: {
    weekShort: ["日", "一", "二", "三", "四", "五", "六"],
    weekFull: ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"],
    months: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
    today: "今天",
    backToday: "回到今天",
    add: "＋ 添加班次",
    change: "更换班次",
    none: "这天还没排班",
    noneMonth: "本月还没有排班",
    stats: "本月统计",
    unit: "天",
    filled: (n: number) => `已排 ${n} 天`,
    already: "本月已经排好了",
    stale: (n: number) => `有 ${n} 天和现在的轮班规则对不上，按新规则重排吗？那几天上的第二个班次会一起清掉。`,
    settings: "设置",
    back: "返回",
    save: "保存",
    savedToast: "已保存",
    saveNote: "修改后点右侧「保存」才生效",
    saveNoteDirty: "有未保存的修改",
    saveNoteSub: "未保存关闭会丢弃",
    saveNoteSubDirty: "点右侧「保存」后生效",
    reminder: "提醒",
    reminderPrev: "前一天提醒",
    reminderOn: "开",
    reminderOff: "关",
    reminderTime: "提醒时间",
    reminderHint: "打开后，每天到这个时间提醒第二天的班次。",
    reminderNote: "当天的提醒需要前一天进入一次排班日历插件。",
    saveFailed: "操作失败，请稍后再试",
    reminderUnsupported: "这台设备不能发通知（网页上不行），用手机或桌面 App。",    notifyTitle: (names: string) => `明天：${names}`,
    workDays: (n: number) => `上班 ${n} 天`,
    restDays: (n: number) => `休息 ${n} 天`,
    title: (y: number, m: number) => `${y}年${m}月`,
    shiftsTitle: "班次",
    rotaTitle: "轮班规则",
    colorTitle: "颜色",
    colorDefault: "默认",
    colorCustom: "自定义",
    colorConfirm: "确定",
    weekStartTitle: "一周开始",
    weekStartHint: "日历的列从这一天开始排，默认星期一。",
    weatherTitle: "天气（接下来顶部）",
    weatherHint: "给「接下来」顶部的周条选一个城市，每天班次上方会显示天气和温度；不选就只显示班次。天气来自 Open-Meteo，不需要密钥。",
    weatherPlaceholder: "搜索城市，如 金昌 / 北京",
    weatherSearch: "搜索",
    weatherSearching: "搜索中…",
    weatherNoResult: "没找到这个城市",
    weatherNeedName: "请输入城市名",
    weatherCurrent: (name: string) => `当前：${name}`,
    weatherClear: "不用天气",
    weatherUseLoc: "使用当前位置",
    weatherLocating: "定位中…",
    weatherLocFail: "取不到位置，用上面的城市搜索吧",
    weatherFailed: "网络出问题时请稍后再试",
    newShift: "新班次名",
    addShort: "＋",
    workLabel: "上班",
    restLabel: "休息",
    seriesEmpty: "轮班至少要有一个班次",
    cycleTitle: "周期轮班",
    cycleStep1: "第一步：设置最小轮班周期",
    cycleStep2: "第二步：选择今日班次",
    cycleCurrent: (n: number) => `当前周期：${n} 天`,
    cycleClear: "清除",
    cycleEmptyHint: "还没有班次，点下面的班次加进周期",
    cycleStep1Hint: "点下面的班次加入周期，点周期标签上的 × 去掉；可以重复。",
    cycleNext: "下一步",
    cycleNow: "今",
    cycleStep2Hint: "点周期里的一个班次，把它当作今天；班表按它循环。",
    cyclePreviewTitle: "班表预览",
    cycleGenerate: "生成到日历",
    cycleStaged: "新周期已选好，点「保存」后生效",
    cycleEdit: "周期轮班",
    cycleHint: "先排好最小轮班周期，再选今天是什么班，生成到日历。",
    cycleSummary: (today: string, n: number) => `今天：${today} · ${n} 天一轮`,
    dupName: (n: string) => `已经有叫「${n}」的班次了`,
    needName: "班次名不能为空",
    tooLong: "班次名最多 8 个字",
    tooMany: `最多 ${MAX_SHIFTS} 个班次`,
    renamed: (a: string, b: string) => `「${a}」改名为「${b}」`,
    removeShift: (n: string) => `删除班次「${n}」？历史里用过它的日子会保留原名，以灰色显示。`,
    removed: (n: number) => `已删，${n} 个历史日子保留原名`,
  },
  en: {
    weekShort: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    weekFull: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    today: "Today",
    backToday: "Today",
    add: "＋ Add shift",
    change: "Change shift",
    none: "No shift on this day",
    noneMonth: "No shifts this month yet",
    stats: "This month",
    unit: "days",
    filled: (n: number) => `Wrote ${n} days`,
    already: "This month is already filled",
    stale: (n: number) => `${n} days don't match the current rota. Lay those out again? Second shifts on them are removed too.`,
    settings: "Settings",
    back: "Back",
    save: "Save",
    savedToast: "Saved",
    saveNote: "Tap Save on the right to apply changes",
    saveNoteDirty: "Unsaved changes",
    saveNoteSub: "Closing without saving discards them",
    saveNoteSubDirty: "Tap Save on the right to apply them",
    reminder: "Reminder",
    reminderPrev: "Day before",
    reminderOn: "On",
    reminderOff: "Off",
    reminderTime: "Time",
    reminderHint: "When on, reminds you of the next day's shift at this time every day.",
    reminderNote: "For that day's reminder, open the Shift calendar plugin once the day before.",
    saveFailed: "Something went wrong — try again",
    reminderUnsupported: "This device can't send notifications (not on the web); use the phone or desktop app.",
    notifyTitle: (names: string) => `Tomorrow: ${names}`,
    workDays: (n: number) => `Work ${n}`,
    restDays: (n: number) => `Rest ${n}`,
    title: (y: number, m: number) =>
      `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${y}`,
    shiftsTitle: "Shifts",
    rotaTitle: "Rota",
    colorTitle: "Color",
    colorDefault: "Default",
    colorCustom: "Custom",
    colorConfirm: "Apply",
    weekStartTitle: "Week starts on",
    weekStartHint: "Calendar columns start on this day; Monday by default.",
    weatherTitle: "Weather (top of Up next)",
    weatherHint: "Pick a city for the week strip at the top of Up next — each day shows the weather and temperature above its shift. With no city, only shifts show. Weather comes from Open-Meteo, no key needed.",
    weatherPlaceholder: "Search a city, e.g. Beijing",
    weatherSearch: "Search",
    weatherSearching: "Searching…",
    weatherNoResult: "No matching city",
    weatherNeedName: "Enter a city name",
    weatherCurrent: (name: string) => `City: ${name}`,
    weatherClear: "No weather",
    weatherUseLoc: "Use current location",
    weatherLocating: "Locating…",
    weatherLocFail: "Couldn't get a location — search for a city above",
    weatherFailed: "Couldn't reach the weather service — try again later",
    newShift: "New shift name",
    addShort: "＋",
    workLabel: "Work",
    restLabel: "Rest",
    seriesEmpty: "The rota needs at least one shift",
    cycleTitle: "Cycle rota",
    cycleStep1: "Step 1: Set the smallest cycle",
    cycleStep2: "Step 2: Pick today's shift",
    cycleCurrent: (n: number) => `Cycle: ${n} day${n === 1 ? "" : "s"}`,
    cycleClear: "Clear",
    cycleEmptyHint: "No shifts yet — tap a shift below to add it",
    cycleStep1Hint: "Tap a shift below to add it to the cycle; tap × on a tag to remove it. Repeats are fine.",
    cycleNext: "Next",
    cycleNow: "Now",
    cycleStep2Hint: "Tap the shift in the cycle that is today; the calendar repeats from it.",
    cyclePreviewTitle: "Preview",
    cycleGenerate: "Generate to calendar",
    cycleStaged: "New cycle selected — tap Save to apply it",
    cycleEdit: "Cycle rota",
    cycleHint: "Build the smallest cycle, pick which shift is today, then generate to the calendar.",
    cycleSummary: (today: string, n: number) => `Today: ${today} · ${n}-day cycle`,
    dupName: (n: string) => `There is already a shift called “${n}”`,
    needName: "Shift name can't be empty",
    tooLong: "Shift name is at most 8 characters",
    tooMany: `At most ${MAX_SHIFTS} shifts`,
    renamed: (a: string, b: string) => `Renamed “${a}” to “${b}”`,
    removeShift: (n: string) => `Delete «${n}»? Days already using it keep the old name, shown in grey.`,
    removed: (n: number) => `Deleted; ${n} old days keep the name`,
  },
};

const app = document.querySelector<HTMLElement>("#app")!;
/** 宿主自带的插件设置页（manifest settings）里：只渲染设置，不画日历。 */
const placeSettings = nt.context.place === "settings";

let lang: "zh" | "en" = nt.context.language;
const L = () => STRINGS[lang];

let shifts: Shift[] = PRESETS.map((s) => ({ ...s }));
let rota: Rota = { anchor: "", order: DEFAULT_ORDER.slice(), v: 2 };
let monthDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selected = ymd(new Date());
let month: MonthData = {};
let prevMonth: MonthData = {};
let nextMonth: MonthData = {};
let reminder: Reminder = { on: false, time: "20:00" };
/** 一周的第一列是星期几：0 日、1 一 … 6 六，默认星期一。 */
let weekStart = 1;
let view: "calendar" | "settings" | "cycle1" | "cycle2" = placeSettings ? "settings" : "calendar";
let cycleDraft: string[] = [];
let cycleToday = 0;
let pickerShift: string | null = null;
let pickerCustom = false;
let pickerColor = DEFAULT_CUSTOM_COLOR;
let newName = "";
/** 设置页的草稿快照：只有点「保存」才落盘。 */
let savedShiftsSnap = "";
let savedRota: Rota = { anchor: "", order: [], v: 2 };
let savedReminder: Reminder = { on: false, time: "20:00" };
let savedWeekStart = 1;
/** 天气城市草稿（设置页点了保存才落盘）。 */
let wxPlace: WeatherPlace | null = null;
let savedWxPlaceSnap = "";
let wxQuery = "";
let wxResults: CityResult[] | null = null;
let wxBusy = false;
let wxLocBusy = false;
/** 日历页用来发现「设置页保存了」的存储指纹。 */
let pageSig = "";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** 跑异步操作；出错时弹一下提示，别让未捕获的 rejection 把整页变成「插件出错」。 */
function run(p: Promise<unknown>) {
  void p.catch((err: unknown) => {
    const msg = err instanceof Error && err.message ? err.message : L().saveFailed;
    void nt.ui.toast(msg).catch(() => undefined);
  });
}

function isWork(name: string): boolean {
  return shifts.find((s) => s.name === name)?.work ?? false;
}

/** 给元素画上班次底色（自定义颜色设 --tone / --tone-ink，否则用 tone 主题色类）。 */
function paint<T extends HTMLElement>(node: T, name?: string, fallback: Tone = "chart5"): T {
  const shift = name ? shifts.find((s) => s.name === name) : undefined;
  node.classList.add(`t-${shift?.tone ?? fallback}`);
  if (shift?.color) {
    node.style.setProperty("--tone", shift.color);
    node.style.setProperty("--tone-ink", inkFor(shift.color));
  }
  return node;
}

/** 当前月这天排了什么。 */
function shiftsOn(date: string): string[] {
  return month[date] ?? [];
}

function rotaShift(date: string): string | null {
  return rotaShiftOf(rota, date);
}

/** 左栏里点了某一日（nt.context.item）时跳到那天。 */
function applyItemJump(): boolean {
  const item = nt.context.item;
  if (!item || !DAY_KEY.test(item)) return false;
  const d = parse(item);
  monthDate = new Date(d.getFullYear(), d.getMonth(), 1);
  selected = item;
  return true;
}

let presenceTimer: ReturnType<typeof setTimeout> | undefined;
/** 存储改过后尽快把日历标记、卡片、左栏对齐（和后台的每分钟同步是一回事，这里更即时）。 */
function syncPresenceSoon() {
  clearTimeout(presenceTimer);
  presenceTimer = setTimeout(() => void syncPresence().catch(() => undefined), 500);
}

function monthDates(): string[] {
  const y = monthDate.getFullYear();
  const m = monthDate.getMonth();
  const out: string[] = [];
  for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) out.push(`${y}-${pad(m + 1)}-${pad(d)}`);
  return out;
}

async function loadMonth() {
  const y = monthDate.getFullYear();
  const m = monthDate.getMonth();
  const prev = new Date(y, m - 1, 1);
  const next = new Date(y, m + 1, 1);
  const [cur, p, n] = await Promise.all([
    nt.storage.get(monthKeyOf(y, m)),
    nt.storage.get(monthKeyOf(prev.getFullYear(), prev.getMonth())),
    nt.storage.get(monthKeyOf(next.getFullYear(), next.getMonth())),
  ]);
  const of = (raw: unknown): MonthData =>
    raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as unknown as MonthData) : {};
  month = of(cur);
  prevMonth = of(p);
  nextMonth = of(n);
}

async function saveMonth(next: MonthData) {
  month = next;
  await nt.storage.set(monthKeyOf(monthDate.getFullYear(), monthDate.getMonth()), next as never);
}

function shiftsSignature(list: Shift[]): string {
  return JSON.stringify(list.map(cleanShift));
}

function rotaSignature(r: Rota): string {
  return JSON.stringify({ anchor: r.anchor, order: r.order });
}

async function saveShifts() {
  await nt.storage.set("shifts", shifts.map(cleanShift) as never);
}

async function boot() {
  lang = nt.context.language;
  if (!placeSettings) applyItemJump();
  const [storedShifts, storedRota] = await Promise.all([nt.storage.get("shifts"), nt.storage.get("rota")]);
  if (Array.isArray(storedShifts) && storedShifts.length) {
    const parsed = parseShifts(storedShifts);
    shifts = parsed.shifts;
    if (parsed.dirty) await saveShifts();
  }
  const parsedRota = parseRota(storedRota);
  if (parsedRota && parsedRota.anchor) rota = { anchor: parsedRota.anchor, order: parsedRota.order, v: parsedRota.v };
  if (!rota.anchor) rota = { anchor: ymd(new Date()), order: DEFAULT_ORDER.slice(), v: 2 };
  // 班次删掉了，轮班里的旧名字清掉
  const known = new Set(shifts.map((s) => s.name));
  if (rota.order.some((n) => !known.has(n))) rota = { ...rota, order: rota.order.filter((n) => known.has(n)) };

  const storedWeekStart = await nt.storage.get("weekStart");
  if (typeof storedWeekStart === "number" && Number.isInteger(storedWeekStart) && storedWeekStart >= 0 && storedWeekStart <= 6) {
    weekStart = storedWeekStart;
  }
  reminder = parseReminder(await nt.storage.get("reminder"));
  wxPlace = await readWeatherPlace();
  // 4.1 前的旧「按班次当天提醒」：取消已排的通知，删掉旧键
  const legacyAlarms = await nt.storage.get("alarms");
  if (legacyAlarms !== undefined) {
    if (nt.context.can.notify) {
      if (typeof nt.notify.list === "function") {
        // 宿主能列出实际排着的通知时，只取消真实存在的 s: 条目，不白花 20 次写入
        try {
          const all = await nt.notify.list();
          for (const item of all) {
            if (typeof item?.id !== "string" || !item.id.startsWith("s:")) continue;
            try {
              await nt.notify.cancel(item.id);
            } catch {
              /* 没排过 */
            }
          }
        } catch {
          /* 查不到就算了，旧键照样删 */
        }
      } else {
        const now = new Date();
        for (let i = 0; i < 20; i++) {
          const ds = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
          try {
            await nt.notify.cancel(`s:${ds}`);
          } catch {
            /* 没排过 */
          }
        }
      }
    }
    await nt.storage.remove("alarms");
  }
  await loadMonth();
  syncPresenceSoon();
  if (placeSettings) {
    enterSettings();
    return;
  }
  render();
  void syncReminders();
  pageSig = await readPageSig();
}

/** 日历页盯着存储：设置页（宿主设置弹窗）保存后，这里两秒内跟着刷新。 */
async function readPageSig(): Promise<string> {
  const y = monthDate.getFullYear();
  const m = monthDate.getMonth();
  const prev = new Date(y, m - 1, 1);
  const next = new Date(y, m + 1, 1);
  const vals = await Promise.all([
    nt.storage.get("shifts"),
    nt.storage.get("rota"),
    nt.storage.get("weekStart"),
    nt.storage.get("reminder"),
    nt.storage.get(monthKeyOf(y, m)),
    nt.storage.get(monthKeyOf(prev.getFullYear(), prev.getMonth())),
    nt.storage.get(monthKeyOf(next.getFullYear(), next.getMonth())),
  ]);
  return JSON.stringify(vals);
}

async function pollStorage() {
  if (placeSettings) return;
  try {
    // 跨天了：今天/明天的班、日期高亮、统计都变了，整页重来（不靠午夜定时器，零点没醒着也不怕）
    const today = ymd(new Date());
    if (today !== lastDay) {
      lastDay = today;
      await boot();
      return;
    }
    const sig = await readPageSig();
    if (sig === pageSig) return;
    pageSig = sig;
    await boot();
  } catch {
    /* 读存储失败下次再试 */
  }
}

/** 上次看到的日期，用来知道跨天了。 */
let lastDay = ymd(new Date());

function render() {
  if (view === "settings") {
    app.replaceChildren(renderSettingsPage());
    return;
  }
  if (view === "cycle1") {
    app.replaceChildren(renderCycleStep1());
    return;
  }
  if (view === "cycle2") {
    app.replaceChildren(renderCycleStep2());
    return;
  }
  app.replaceChildren(renderTop(), renderWeek(), renderGrid(), renderDay(), renderStats());
}

function renderTop() {
  const top = el("div", "top");
  const prev = el("button", "nav", "‹");
  prev.setAttribute("aria-label", "prev");
  prev.onclick = () => run(go(-1));
  const next = el("button", "nav", "›");
  next.setAttribute("aria-label", "next");
  next.onclick = () => run(go(1));
  const title = el("div", "title", L().title(monthDate.getFullYear(), monthDate.getMonth() + 1));
  top.append(prev, title, next);
  return top;
}

async function go(delta: number) {
  if (delta === 0) {
    const now = new Date();
    monthDate = new Date(now.getFullYear(), now.getMonth(), 1);
    selected = ymd(now);
  } else {
    monthDate = new Date(monthDate.getFullYear(), monthDate.getMonth() + delta, 1);
    selected = ymd(monthDate);
  }
  await loadMonth();
  render();
}

function renderWeek() {
  const week = el("div", "week");
  for (let i = 0; i < 7; i++) week.append(el("div", "", L().weekShort[(weekStart + i) % 7]));
  return week;
}

function renderGrid() {
  const y = monthDate.getFullYear();
  const m = monthDate.getMonth();
  const offset = (new Date(y, m, 1).getDay() - weekStart + 7) % 7;
  const total = Math.ceil((offset + new Date(y, m + 1, 0).getDate()) / 7) * 7;
  const todayStr = ymd(new Date());
  const grid = el("div", "grid");

  for (let i = 0; i < total; i++) {
    const date = new Date(y, m, 1 - offset + i);
    const ds = ymd(date);
    const cell = el("div", "cell");
    if (date.getMonth() !== m) cell.classList.add("out");
    if (ds === todayStr) cell.classList.add("today");
    if (ds === selected) cell.classList.add("sel");
    cell.append(el("div", "d", String(date.getDate())));

    const names = date.getMonth() === m ? shiftsOn(ds) : (date < new Date(y, m, 1) ? prevMonth[ds] : nextMonth[ds]) ?? [];
    if (names.length) {
      cell.classList.add("has");
      paint(cell, names[0]);
      for (const name of names.slice(0, 2)) cell.append(paint(el("div", "chip", name), name));
    } else if (date.getMonth() === m) {
      const guess = rotaShift(ds);
      if (guess) {
        cell.classList.add("ghost");
        paint(cell, guess);
        cell.append(paint(el("div", "chip", guess), guess));
      }
    }

    cell.onclick = () => {
      if (date.getMonth() !== m) {
        monthDate = new Date(date.getFullYear(), date.getMonth(), 1);
        selected = ds;
        run(loadMonth().then(render));
        return;
      }
      selected = ds;
      render();
    };
    grid.append(cell);
  }
  return grid;
}

function renderDay() {
  const wrap = el("div", "day");
  const head = el("div", "day-head");
  const date = parse(selected);
  const weekday = L().weekFull[date.getDay()];
  const dayText = lang === "zh"
    ? `${date.getFullYear()}年${L().months[date.getMonth()]}${date.getDate()}日`
    : `${L().months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;

  const actions = el("div", "day-actions");
  const back = el("button", "btn ghost", L().backToday);
  back.onclick = () => run(go(0));
  const filled = shiftsOn(selected).length > 0;
  const add = el("button", "btn ghost", filled ? L().change : L().add);
  add.onclick = () => run(changeShift(add));
  actions.append(back, add);
  head.append(actions);

  const list = el("div", "list");
  const names = shiftsOn(selected);
  if (!names.length) {
    const line = el("div", "row");
    line.append(seg(dayText), seg(weekday), el("div", "name", L().none));
    list.append(line);
  }
  names.forEach((name, index) => list.append(row(name, index, index === 0 ? dayText : "", index === 0 ? weekday : "")));

  wrap.append(head, list);
  return wrap;
}

/** 一格：色条＋文字。name 为班次名时用该班次的颜色，没有则用 chart5 主题色。 */
function seg(text: string, name?: string) {
  const box = el("div", "seg");
  if (text) {
    box.append(paint(el("div", "bar"), name), el("div", "seg-text", text));
  }
  return box;
}

function row(name: string, index: number, dayText: string, weekday: string) {
  const line = el("div", "row");
  line.append(seg(dayText, name), seg(weekday, name), seg(name, name));
  void index;
  return line;
}

function renderStats() {
  const wrap = el("div", "stats");
  wrap.append(el("h3", "", L().stats));
  const counts = new Map<string, number>();
  for (const date of monthDates()) {
    for (const name of shiftsOn(date)) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  if (!counts.size) {
    wrap.append(el("div", "empty", L().noneMonth));
    return wrap;
  }
  let work = 0;
  let rest = 0;
  for (const date of monthDates()) {
    const name = shiftsOn(date)[0];
    if (!name) continue;
    if (isWork(name)) work++;
    else rest++;
  }
  if (work + rest > 0) {
    const ratio = el("div", "ratio");
    ratio.append(el("span", "lab", L().workDays(work)));
    const cells = el("div", "cells");
    for (let i = 0; i < work; i++) cells.append(el("i", "w"));
    for (let i = 0; i < rest; i++) cells.append(el("i", "r"));
    ratio.append(cells, el("span", "lab", L().restDays(rest)));
    wrap.append(ratio);
  }

  const total = Math.max(...counts.values());
  const order = shifts.map((s) => s.name).filter((n) => counts.has(n));
  for (const name of counts.keys()) if (!order.includes(name)) order.push(name);
  for (const name of order) {
    const count = counts.get(name) ?? 0;
    const line = el("div", "stat");
    line.append(el("div", "n", name));
    const track = el("div", "track");
    const fill = paint(el("div", "fill"), name);
    fill.style.width = `${Math.round((count / total) * 100)}%`;
    track.append(fill);
    line.append(track, el("div", "c", `${count}${L().unit}`));
    wrap.append(line);
  }
  return wrap;
}

function pageTop(title: string, onBack: () => void, right?: HTMLElement) {
  const top = el("div", "top page-top");
  const back = el("button", "nav back", "‹");
  back.setAttribute("aria-label", L().back);
  back.onclick = onBack;
  top.append(back, el("div", "title", title));
  if (right) top.append(right);
  return top;
}

function enterSettings() {
  pickerShift = null;
  pickerCustom = false;
  newName = "";
  // 记下每个班次进设置页时的名字（查改名用，不存盘）
  shifts = shifts.map((s) => ({ ...s, orig: s.name }));
  savedShiftsSnap = shiftsSignature(shifts);
  savedRota = { anchor: rota.anchor, order: rota.order.slice(), v: 2 };
  savedReminder = { ...reminder };
  savedWeekStart = weekStart;
  savedWxPlaceSnap = JSON.stringify(wxPlace);
  wxQuery = "";
  wxResults = null;
  wxBusy = false;
  wxLocBusy = false;
  view = "settings";
  window.scrollTo(0, 0);
  render();
}

function settingsDirty(): boolean {
  return (
    shiftsSignature(shifts) !== savedShiftsSnap ||
    rotaSignature(rota) !== rotaSignature(savedRota) ||
    reminder.on !== savedReminder.on ||
    reminder.time !== savedReminder.time ||
    weekStart !== savedWeekStart ||
    JSON.stringify(wxPlace) !== savedWxPlaceSnap
  );
}

async function rewriteHistoryRenames(renames: Map<string, string>) {
  const keys = (await nt.storage.keys()).filter((k) => MONTH_KEY.test(k)).sort().slice(-MONTHS_RENAME_LIMIT);
  for (const key of keys) {
    const rawData = await nt.storage.get(key);
    if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) continue;
    const data = { ...(rawData as unknown as MonthData) };
    let changed = false;
    for (const [date, names] of Object.entries(data)) {
      if (Array.isArray(names) && names.some((n) => renames.has(n))) {
        data[date] = names.map((n) => renames.get(n) ?? n);
        changed = true;
      }
    }
    if (changed) await nt.storage.set(key, data as never);
  }
}

/** 点「保存」时才写盘：和上次快照逐项对比，只写变了的部分；反复试颜色、改名都不会中途写存储。 */
async function saveSettings() {
  if (!settingsDirty()) {
    pickerShift = null;
    pickerCustom = false;
    render();
    return;
  }
  const shiftsChanged = shiftsSignature(shifts) !== savedShiftsSnap;
  const renames = new Map<string, string>();
  for (const s of shifts) {
    if (s.orig && s.orig !== s.name) renames.set(s.orig, s.name);
  }
  // 改名/删班次会顺带改 rota.order，但不算换了轮班周期，不该因此重排一年
  const remainingNames = new Set(shifts.map((s) => s.name));
  const expectedOrder = savedRota.order
    .map((n) => renames.get(n) ?? n)
    .filter((n) => remainingNames.has(n));
  const rotaChanged = rota.anchor !== savedRota.anchor || JSON.stringify(rota.order) !== JSON.stringify(expectedOrder);
  const rotaSavedChanged = rotaSignature(rota) !== rotaSignature(savedRota);
  const reminderChanged = reminder.on !== savedReminder.on || reminder.time !== savedReminder.time;
  const weekStartChanged = weekStart !== savedWeekStart;
  const wxChanged = JSON.stringify(wxPlace) !== savedWxPlaceSnap;

  if (shiftsChanged) {
    await saveShifts();
    if (renames.size) await rewriteHistoryRenames(renames);
  }
  if (rotaSavedChanged) await saveRota(rota);
  if (reminderChanged) await nt.storage.set("reminder", { on: reminder.on, time: reminder.time });
  if (weekStartChanged) await nt.storage.set("weekStart", weekStart);
  if (wxChanged) {
    if (wxPlace) await nt.storage.set("wxPlace", wxPlace as never);
    else await nt.storage.remove("wxPlace");
  }

  savedShiftsSnap = shiftsSignature(shifts);
  savedRota = { anchor: rota.anchor, order: rota.order.slice(), v: 2 };
  savedReminder = { ...reminder };
  savedWeekStart = weekStart;
  savedWxPlaceSnap = JSON.stringify(wxPlace);
  // 留在设置页：把草稿基线换成刚保存的内容，继续编辑不用重开
  shifts = shifts.map((s) => ({ ...s, orig: s.name }));
  pickerShift = null;
  pickerCustom = false;
  if (rotaChanged) {
    const now = new Date();
    monthDate = new Date(now.getFullYear(), now.getMonth(), 1);
    selected = ymd(now);
  }
  if (rotaChanged || shiftsChanged) await loadMonth();
  render();
  if (reminderChanged || rotaChanged || shiftsChanged) {
    if (reminder.on) await syncReminders();
    else if (reminderChanged) await cancelReminders();
  }
  syncPresenceSoon();
  if (wxChanged) void refreshWeather(true).catch(() => undefined);
  await nt.ui.toast(L().savedToast).catch(() => undefined);
  if (rotaChanged) await fillMonth();
}

function renderSaveBar() {
  const dirty = settingsDirty();
  const bar = el("div", "host-save-bar" + (dirty ? " dirty" : ""));
  const note = el("div", "save-note");
  note.append(
    el("div", "save-note-title", dirty ? L().saveNoteDirty : L().saveNote),
    el("div", "save-note-sub", dirty ? L().saveNoteSubDirty : L().saveNoteSub),
  );
  const saveBtn = el("button", "save-btn", L().save);
  saveBtn.type = "button";
  saveBtn.disabled = !dirty;
  saveBtn.onclick = () => run(saveSettings());
  bar.append(note, saveBtn);
  return bar;
}

function renderSettingsPage() {
  const page = el("div", "settings-page");
  if (!placeSettings) return page;
  page.append(renderSaveBar(), renderSettings());
  if (pickerShift) {
    const target = shifts.find((s) => s.name === pickerShift);
    if (target) page.append(renderColorPicker(target));
    else pickerShift = null;
  }
  return page;
}

/** 周期两步页登记过的系统返回（手机返回键 / 电脑路径返回）：离开这一步就撤掉。 */
let backOff: (() => void) | null = null;

function clearBack() {
  try {
    backOff?.();
  } catch {
    /* 宿主没这一层 */
  }
  backOff = null;
}

function pushBack(title: string, back: () => void) {
  clearBack();
  try {
    backOff = nt.ui.onBack(back, { title });
  } catch {
    backOff = null;
  }
}

/** 周期页回到设置页。 */
function backToSettings() {
  clearBack();
  view = "settings";
  window.scrollTo(0, 0);
  render();
}

/** 打开周期第一步。 */
function openStep1() {
  view = "cycle1";
  window.scrollTo(0, 0);
  pushBack(L().cycleTitle, backToSettings);
  render();
}

/** 周期第二步（从第一步过来或从第二步内部重画时调用）。 */
function openStep2() {
  view = "cycle2";
  window.scrollTo(0, 0);
  pushBack(L().cycleTitle, openStep1);
  render();
}

function openCycle() {
  cycleDraft = rota.order.slice();
  cycleToday = rota.anchor && cycleDraft.length
    ? mod(diffDays(rota.anchor, ymd(new Date())), cycleDraft.length)
    : 0;
  openStep1();
}

function renderCycleStep1() {
  const page = el("div", "settings-page cycle-page");
  page.append(pageTop(L().cycleTitle, () => backToSettings()));
  const wrap = el("div", "settings cycle-setup");
  wrap.append(el("div", "step-title", L().cycleStep1));

  const countRow = el("div", "cycle-count");
  countRow.append(el("div", "cycle-count-text", L().cycleCurrent(cycleDraft.length)));
  const clear = el("button", "btn ghost small-btn", L().cycleClear);
  clear.disabled = !cycleDraft.length;
  clear.onclick = () => {
    cycleDraft = [];
    cycleToday = 0;
    render();
  };
  countRow.append(clear);
  wrap.append(countRow);

  const box = el("div", "cycle-box");
  if (!cycleDraft.length) box.append(el("div", "cycle-empty", L().cycleEmptyHint));
  cycleDraft.forEach((name, index) => {
    const tag = paint(el("button", "cycle-tag"), name);
    tag.type = "button";
    tag.append(el("span", "cycle-tag-text", name), el("span", "cycle-tag-x", "×"));
    tag.onclick = () => {
      cycleDraft = cycleDraft.filter((_, i) => i !== index);
      if (cycleToday >= cycleDraft.length) cycleToday = 0;
      render();
    };
    box.append(tag);
  });
  wrap.append(box, el("div", "hint", L().cycleStep1Hint));

  const palette = el("div", "cycle-palette");
  for (const shift of shifts) {
    const btn = paint(el("button", "palette-btn", shift.name), shift.name);
    btn.type = "button";
    btn.onclick = () => {
      cycleDraft = [...cycleDraft, shift.name];
      render();
    };
    palette.append(btn);
  }
  wrap.append(palette);

  const next = el("button", "btn fill-btn", L().cycleNext);
  next.onclick = () => {
    if (!cycleDraft.length) {
      run(nt.ui.toast(L().seriesEmpty));
      return;
    }
    if (cycleToday >= cycleDraft.length) cycleToday = 0;
    openStep2();
  };
  wrap.append(next);
  page.append(wrap);
  return page;
}

function renderCyclePreview() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const todayStr = ymd(now);
  const offset = (new Date(y, m, 1).getDay() - weekStart + 7) % 7;
  const total = Math.ceil((offset + new Date(y, m + 1, 0).getDate()) / 7) * 7;
  const wrap = el("div", "preview");
  wrap.append(el("div", "preview-month", L().title(y, m + 1)));
  const week = el("div", "week preview-week");
  for (let i = 0; i < 7; i++) week.append(el("div", "", L().weekShort[(weekStart + i) % 7]));
  wrap.append(week);
  const grid = el("div", "preview-grid");
  for (let i = 0; i < total; i++) {
    const date = new Date(y, m, 1 - offset + i);
    const ds = ymd(date);
    const cell = el("div", "pv-cell");
    if (date.getMonth() !== m) cell.classList.add("out");
    if (ds === todayStr) cell.classList.add("today");
    cell.append(el("div", "pv-d", String(date.getDate())));
    if (date.getMonth() === m && cycleDraft.length) {
      const name = cycleDraft[mod(cycleToday + diffDays(todayStr, ds), cycleDraft.length)];
      paint(cell, name);
      cell.append(paint(el("div", "pv-chip", name), name));
    }
    grid.append(cell);
  }
  wrap.append(grid);
  return wrap;
}

function renderCycleStep2() {
  const page = el("div", "settings-page cycle-page");
  page.append(pageTop(L().cycleTitle, () => openStep1()));
  const wrap = el("div", "settings cycle-setup");
  wrap.append(el("div", "step-title", L().cycleStep2));

  const box = el("div", "cycle-box cycle-box-pick");
  cycleDraft.forEach((name, index) => {
    const btn = paint(el("button", "cycle-pick" + (index === cycleToday ? " on" : "")), name);
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(index === cycleToday));
    btn.append(el("span", "cycle-pick-text", name));
    if (index === cycleToday) btn.append(el("span", "cycle-now", L().cycleNow));
    btn.onclick = () => {
      cycleToday = index;
      render();
    };
    box.append(btn);
  });
  wrap.append(box, el("div", "hint", L().cycleStep2Hint));

  wrap.append(el("div", "preview-title", L().cyclePreviewTitle));
  wrap.append(renderCyclePreview());

  const generate = el("button", "btn fill-btn", L().cycleGenerate);
  generate.onclick = () => run(generateFromCycle());
  wrap.append(generate);
  page.append(wrap);
  return page;
}

async function generateFromCycle() {
  if (!cycleDraft.length) {
    await nt.ui.toast(L().seriesEmpty);
    return;
  }
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate() - cycleToday);
  rota = { anchor: ymd(base), order: cycleDraft.slice(), v: 2 };
  backToSettings();
  await nt.ui.toast(L().cycleStaged);
}

function renderReminder() {
  const group = el("div", "set-group");
  group.append(el("div", "set-title", L().reminder));

  const card = el("div", "group-card reminder-card");
  const row = el("div", "reminder-row");
  row.append(el("div", "n", L().reminderPrev));
  if (reminder.on) {
    const time = document.createElement("nt-time") as HTMLElement & { value: string };
    time.setAttribute("value", reminder.time);
    time.setAttribute("aria-label", L().reminderTime);
    time.addEventListener("change", () => {
      if (time.value && time.value !== reminder.time) setReminder({ ...reminder, time: time.value });
      else render();
    });
    row.append(el("div", "reminder-time", L().reminderTime), time);
  }
  const sw = document.createElement("nt-switch") as HTMLElement & { checked: boolean };
  sw.setAttribute("aria-label", L().reminderPrev);
  if (reminder.on) sw.setAttribute("checked", "");
  sw.addEventListener("change", () => setReminder({ ...reminder, on: sw.checked }));
  row.append(sw);
  card.append(row);
  group.append(card);

  group.append(el("div", "hint", L().reminderHint));
  group.append(el("div", "hint", L().reminderNote));
  if (!nt.context.can.notify) group.append(el("div", "hint", L().reminderUnsupported));
  return group;
}

function setReminder(next: Reminder) {
  reminder = next;
  render();
}

function renderSettings() {
  const wrap = el("div", "settings");

  const shiftsGroup = el("div", "set-group");
  shiftsGroup.append(el("div", "set-title", L().shiftsTitle));
  const shiftCard = el("div", "group-card shift-list");
  for (const shift of shifts) shiftCard.append(shiftRow(shift));

  const addRow = el("div", "shift-row shift-add");
  const addInput = document.createElement("input");
  addInput.type = "text";
  addInput.className = "shift-name";
  addInput.placeholder = L().newShift;
  addInput.value = newName;
  addInput.oninput = () => {
    newName = addInput.value;
  };
  const addBtn = el("button", "add-btn", L().addShort);
  addBtn.type = "button";
  addBtn.setAttribute("aria-label", L().newShift);
  addBtn.onclick = () => run(addShiftDef());
  addRow.append(addInput, addBtn);
  shiftCard.append(addRow);
  shiftsGroup.append(shiftCard);
  wrap.append(shiftsGroup);

  const rotaGroup = el("div", "set-group");
  rotaGroup.append(el("div", "set-title", L().rotaTitle));
  const rotaCard = el("div", "group-card rota-card");
  const summary = el("div", "rota-summary");
  const cycleLine = el("div", "rota-cycle");
  for (const name of rota.order) cycleLine.append(paint(el("span", "rota-tag", name), name));
  summary.append(cycleLine);
  const todayShift = rotaShift(ymd(new Date()));
  if (todayShift) summary.append(el("div", "rota-today", L().cycleSummary(todayShift, rota.order.length)));
  rotaCard.append(summary);
  const cycleBtn = el("button", "btn cycle-btn", L().cycleEdit);
  cycleBtn.onclick = () => openCycle();
  rotaCard.append(cycleBtn);
  rotaGroup.append(rotaCard, el("div", "hint", L().cycleHint));
  wrap.append(rotaGroup);

  wrap.append(renderReminder());

  const weekGroup = el("div", "set-group");
  weekGroup.append(el("div", "set-title", L().weekStartTitle));
  const seg = document.createElement("nt-segmented") as HTMLElement & { value: string };
  seg.className = "week-seg";
  seg.setAttribute("value", String(weekStart));
  for (const day of [1, 2, 3, 4, 5, 6, 0]) {
    const option = document.createElement("option");
    option.setAttribute("value", String(day));
    option.textContent = L().weekShort[day];
    option.setAttribute("title", lang === "zh" ? `周${L().weekShort[day]}` : L().weekShort[day]);
    seg.append(option);
  }
  seg.addEventListener("change", () => setWeekStart(Number(seg.value)));
  weekGroup.append(seg, el("div", "hint", L().weekStartHint));
  wrap.append(weekGroup);
  wrap.append(renderWeatherSettings());
  return wrap;
}

function setWeekStart(day: number) {
  if (day === weekStart) return;
  weekStart = day;
  render();
}

function wxPlaceLabel(p: WeatherPlace): string {
  return p.adm ? `${p.name} · ${p.adm}` : p.name;
}

function renderWeatherSettings() {
  const group = el("div", "set-group");
  group.append(el("div", "set-title", L().weatherTitle));
  const card = el("div", "group-card wx-card");

  if (wxPlace) {
    const cur = el("div", "wx-current");
    cur.append(el("div", "wx-place", L().weatherCurrent(wxPlaceLabel(wxPlace))));
    const clear = el("button", "btn ghost small-btn", L().weatherClear);
    clear.type = "button";
    clear.onclick = () => {
      wxPlace = null;
      wxResults = null;
      render();
    };
    cur.append(clear);
    card.append(cur);
  }

  const search = el("div", "wx-search");
  const input = document.createElement("input");
  input.type = "text";
  input.className = "shift-name wx-input";
  input.placeholder = L().weatherPlaceholder;
  input.value = wxQuery;
  input.oninput = () => {
    wxQuery = input.value;
  };
  input.onkeydown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      run(doWeatherSearch());
    }
  };
  const go = el("button", "btn small-btn wx-go", wxBusy ? L().weatherSearching : L().weatherSearch);
  go.type = "button";
  go.disabled = wxBusy;
  go.onclick = () => run(doWeatherSearch());
  search.append(input, go);
  card.append(search);

  if (wxResults) {
    if (!wxResults.length) card.append(el("div", "wx-empty", L().weatherNoResult));
    else {
      const list = el("div", "wx-results");
      for (const r of wxResults) {
        const item = el("button", "wx-result");
        item.type = "button";
        item.append(el("span", "wx-result-name", r.name), el("span", "wx-result-adm", r.adm));
        item.onclick = () => {
          wxPlace = { name: r.name, adm: r.adm || undefined, lat: r.lat, lon: r.lon };
          wxResults = null;
          wxQuery = "";
          render();
        };
        list.append(item);
      }
      card.append(list);
    }
  }

  if (nt.context.can.location) {
    const loc = el("button", "btn ghost small-btn wx-loc", wxLocBusy ? L().weatherLocating : L().weatherUseLoc);
    loc.type = "button";
    loc.disabled = wxLocBusy;
    loc.onclick = () => run(doWeatherLocation());
    card.append(loc);
  }
  group.append(card, el("div", "hint", L().weatherHint));
  return group;
}

async function doWeatherSearch() {
  const kw = wxQuery.trim();
  if (!kw) {
    await nt.ui.toast(L().weatherNeedName);
    return;
  }
  wxBusy = true;
  render();
  try {
    wxResults = await lookupCities(kw);
    if (!wxResults.length) await nt.ui.toast(L().weatherNoResult).catch(() => undefined);
  } catch {
    wxResults = null;
    await nt.ui.toast(L().weatherFailed).catch(() => undefined);
  } finally {
    wxBusy = false;
    render();
  }
}

async function doWeatherLocation() {
  wxLocBusy = true;
  render();
  try {
    const pos = await nt.device.location();
    const lat = Math.round(pos.latitude * 100) / 100;
    const lon = Math.round(pos.longitude * 100) / 100;
    const name = await reverseGeocode(lat, lon);
    wxPlace = { name, lat, lon };
    wxResults = null;
  } catch {
    await nt.ui.toast(L().weatherLocFail).catch(() => undefined);
  } finally {
    wxLocBusy = false;
    render();
  }
}

function shiftRow(shift: Shift) {
  const box = el("div", "shift-wrap");
  const line = el("div", "shift-row");

  const dot = paint(el("button", "dot"), shift.name);
  dot.setAttribute("aria-label", L().colorTitle);
  dot.onclick = () => openColorPicker(shift.name);

  const name = document.createElement("input");
  name.type = "text";
  name.className = "shift-name";
  name.value = shift.name;
  name.maxLength = 8;
  name.onchange = () => run(renameShift(shift.name, name.value));

  const work = document.createElement("nt-chip") as HTMLElement & { selected: boolean };
  work.className = "work-chip";
  work.setAttribute("aria-label", L().workLabel);
  if (shift.work) work.setAttribute("selected", "");
  work.textContent = shift.work ? L().workLabel : L().restLabel;
  work.addEventListener("click", () => run(toggleWork(shift.name)));

  const del = el("button", "x", "×");
  del.onclick = () => run(removeShiftDef(shift.name));

  line.append(dot, name, work, del);
  box.append(line);
  return box;
}

function openColorPicker(name: string) {
  const shift = shifts.find((s) => s.name === name);
  if (!shift) return;
  pickerShift = name;
  const existing = shift.color;
  pickerCustom = !!existing && !COLOR_PRESETS.some((p) => p.hex === existing);
  pickerColor = existing ?? DEFAULT_CUSTOM_COLOR;
  render();
}

function closeColorPicker() {
  pickerShift = null;
  pickerCustom = false;
  render();
}

function renderColorPicker(shift: Shift): HTMLElement {
  const overlay = el("div", "color-overlay");
  overlay.style.background = OVERLAY_BG;
  overlay.onclick = (event) => {
    if (event.target === overlay) closeColorPicker();
  };
  const card = el("div", "color-card");
  card.style.boxShadow = CARD_SHADOW;
  card.onclick = (event) => event.stopPropagation();

  const head = el("div", "color-head");
  head.append(el("div", "color-title", L().colorTitle));
  const close = el("button", "color-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", L().back);
  close.onclick = () => closeColorPicker();
  head.append(close);
  card.append(head);

  const preview = el("div", "color-shift");
  preview.append(paint(el("span", "dot"), shift.name), el("span", "color-shift-name", shift.name));
  card.append(preview);

  const choices = el("div", "color-choices");
  const active = shift.color;
  const presetSelected = active ? COLOR_PRESETS.find((p) => p.hex === active) : undefined;
  const customSelected = !!active && !presetSelected;

  const def = el("button", `color-choice default t-${shift.tone}` + (!active ? " on" : ""));
  def.type = "button";
  def.setAttribute("aria-label", L().colorDefault);
  if (!active) def.append(el("span", "check", "✓"));
  def.onclick = () => setShiftColor(shift.name, undefined);
  choices.append(def);

  for (const preset of COLOR_PRESETS) {
    const on = active === preset.hex;
    const sw = el("button", "color-choice" + (on ? " on" : ""));
    sw.type = "button";
    sw.style.setProperty("--choice", preset.hex);
    sw.setAttribute("aria-label", preset[lang]);
    if (on) {
      const check = el("span", "check", "✓");
      check.style.setProperty("--choice-ink", inkFor(preset.hex));
      sw.append(check);
    }
    sw.onclick = () => setShiftColor(shift.name, preset.hex);
    choices.append(sw);
  }

  const custom = el("button", "color-choice rainbow" + (customSelected ? " on" : ""));
  custom.type = "button";
  custom.style.background = RAINBOW_GRADIENT;
  custom.setAttribute("aria-label", L().colorCustom);
  if (customSelected) {
    const check = el("span", "check", "✓");
    check.style.setProperty("--choice-ink", "#ffffff");
    check.style.textShadow = CHECK_SHADOW;
    custom.append(check);
  }
  custom.onclick = () => {
    if (pickerCustom) {
      pickerCustom = false;
      render();
      return;
    }
    pickerCustom = true;
    pickerColor = active ?? DEFAULT_CUSTOM_COLOR;
    render();
  };
  choices.append(custom);
  card.append(choices);

  if (pickerCustom) card.append(renderCustomColor(shift));
  overlay.append(card);
  return overlay;
}

function renderCustomColor(shift: Shift): HTMLElement {
  const rgb0 = hexToRgb(pickerColor) ?? [32, 113, 243];
  let [h, s, v] = rgbToHsv(rgb0[0], rgb0[1], rgb0[2]);

  const wrap = el("div", "cp");
  const sv = el("div", "cp-sv");
  sv.style.backgroundImage = SV_OVERLAY_IMAGE;
  const svKnob = el("span", "cp-sv-knob");
  sv.append(svKnob);
  const hue = el("div", "cp-hue");
  hue.style.background = HUE_GRADIENT;
  const hueKnob = el("span", "cp-hue-knob");
  hue.append(hueKnob);
  for (const knob of [svKnob, hueKnob]) {
    knob.style.border = KNOB_BORDER;
    knob.style.boxShadow = KNOB_SHADOW;
  }

  const inputs = el("div", "cp-inputs");
  const hexWrap = el("label", "cp-field cp-hex");
  hexWrap.append(el("span", "cp-hash", "#"));
  const hexInput = document.createElement("input");
  hexInput.type = "text";
  hexInput.maxLength = 6;
  hexInput.setAttribute("autocomplete", "off");
  hexInput.setAttribute("spellcheck", "false");
  hexInput.value = pickerColor.slice(1);
  hexWrap.append(hexInput);
  inputs.append(hexWrap);

  const numInputs: HTMLInputElement[] = [];
  for (const label of ["R", "G", "B"]) {
    const field = el("label", "cp-field cp-num");
    field.append(el("span", "cp-num-label", label));
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "numeric";
    input.maxLength = 3;
    input.setAttribute("autocomplete", "off");
    field.append(input);
    inputs.append(field);
    numInputs.push(input);
  }

  const apply = el("button", "btn fill-btn cp-apply", L().colorConfirm);
  apply.type = "button";
  apply.onclick = () => setShiftColor(shift.name, pickerColor);

  const sync = (opts: { hex?: boolean; nums?: boolean }) => {
    const [r, g, b] = hsvToRgb(h, s, v);
    const hex = rgbToHex(r, g, b);
    pickerColor = hex;
    sv.style.backgroundColor = `hsl(${Math.round(h)}, 100%, 50%)`;
    svKnob.style.left = `${s * 100}%`;
    svKnob.style.top = `${(1 - v) * 100}%`;
    svKnob.style.backgroundColor = hex;
    hueKnob.style.left = `${(h / 360) * 100}%`;
    hueKnob.style.backgroundColor = `hsl(${Math.round(h)}, 100%, 50%)`;
    if (opts.hex !== false) hexInput.value = hex.slice(1);
    if (opts.nums !== false) {
      numInputs[0].value = String(r);
      numInputs[1].value = String(g);
      numInputs[2].value = String(b);
    }
  };

  const setFromHex = (value: string, keepHexField: boolean) => {
    const norm = normalizeHex(value);
    if (!norm) return;
    const rgb = hexToRgb(norm);
    if (!rgb) return;
    [h, s, v] = rgbToHsv(rgb[0], rgb[1], rgb[2]);
    sync({ hex: !keepHexField, nums: true });
  };

  hexInput.oninput = () => {
    const raw = hexInput.value.replace(/[^0-9a-fA-F]/g, "").slice(0, 6);
    if (raw !== hexInput.value) hexInput.value = raw;
    if (raw.length === 6) setFromHex(raw, true);
  };
  hexInput.onchange = () => {
    const norm = normalizeHex(hexInput.value) ?? pickerColor;
    hexInput.value = norm.slice(1);
    setFromHex(norm, true);
  };

  const readNums = (): [number, number, number] => {
    const vals = numInputs.map((input) => {
      const n = Number(input.value);
      return Number.isFinite(n) ? Math.max(0, Math.min(255, Math.round(n))) : 0;
    });
    return [vals[0], vals[1], vals[2]];
  };
  for (const input of numInputs) {
    input.onchange = () => {
      const [r, g, b] = readNums();
      [h, s, v] = rgbToHsv(r, g, b);
      sync({ hex: true, nums: true });
    };
  }

  const drag = (elem: HTMLElement, onMove: (fx: number, fy: number) => void) => {
    let dragging = false;
    const move = (event: PointerEvent) => {
      const rect = elem.getBoundingClientRect();
      const fx = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      const fy = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
      onMove(fx, fy);
    };
    elem.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      dragging = true;
      try {
        elem.setPointerCapture(event.pointerId);
      } catch {
        /* 不支持捕获也能拖 */
      }
      move(event);
    });
    elem.addEventListener("pointermove", (event) => {
      if (dragging) move(event);
    });
    const stop = () => {
      dragging = false;
    };
    elem.addEventListener("pointerup", stop);
    elem.addEventListener("pointercancel", stop);
  };

  drag(sv, (fx, fy) => {
    s = fx;
    v = 1 - fy;
    sync({ hex: true, nums: true });
  });
  drag(hue, (fx) => {
    h = fx * 360;
    sync({ hex: true, nums: true });
  });

  sync({ hex: true, nums: true });
  wrap.append(sv, hue, inputs, apply);
  return wrap;
}

function setShiftColor(name: string, color?: string) {
  shifts = shifts.map((s) => {
    if (s.name !== name) return s;
    return color
      ? { name: s.name, tone: s.tone, color, work: s.work, orig: s.orig }
      : { name: s.name, tone: s.tone, work: s.work, orig: s.orig };
  });
  pickerShift = null;
  pickerCustom = false;
  render();
}

async function addShiftDef() {
  const name = newName.trim();
  if (!name) {
    await nt.ui.toast(L().needName);
    return;
  }
  if (shifts.some((s) => s.name === name)) {
    await nt.ui.toast(L().dupName(name));
    return;
  }
  if (name.length > 8) {
    await nt.ui.toast(L().tooLong);
    return;
  }
  if (shifts.length >= MAX_SHIFTS) {
    await nt.ui.toast(L().tooMany);
    return;
  }
  const used = new Set(shifts.map((s) => s.tone));
  const tone = TONES.find((t) => !used.has(t)) ?? "chart5";
  shifts = [...shifts, { name, tone, work: false }];
  newName = "";
  render();
}

async function toggleWork(name: string) {
  shifts = shifts.map((s) => (s.name === name ? { ...s, work: !s.work } : s));
  render();
}

async function removeShiftDef(name: string) {
  const ok = await nt.ui.confirm(L().removeShift(name));
  if (!ok) return;
  shifts = shifts.filter((s) => s.name !== name);
  rota = { ...rota, order: rota.order.filter((n) => n !== name) };
  if (pickerShift === name) {
    pickerShift = null;
    pickerCustom = false;
  }
  render();
}

async function renameShift(oldName: string, raw: string) {
  const newName = raw.trim();
  if (!newName || newName === oldName) {
    render();
    return;
  }
  if (newName.length > 8) {
    await nt.ui.toast(L().tooLong);
    render();
    return;
  }
  if (shifts.some((s) => s.name === newName)) {
    await nt.ui.toast(L().dupName(newName));
    render();
    return;
  }
  shifts = shifts.map((s) => (s.name === oldName ? { ...s, name: newName } : s));
  if (pickerShift === oldName) pickerShift = newName;
  rota = { ...rota, order: rota.order.map((n) => (n === oldName ? newName : n)) };
  render();
}

/** 本页上次成功排好的提醒（和计划逐条比对，只补缺 / 改掉的，不再整批重排 15 条）。null = 还不知道这台设备上排了什么。 */
let scheduledReminders: ScheduledReminder[] | null = null;

/** 前一天提醒：开着就排未来 20 天里能排的（最多 15 条）；关着不碰通知。 */
async function syncReminders() {
  try {
    if (!nt.context.can.notify || !reminder.on) return;
    const plan = await buildReminderPlan(lang, reminder, rota, (key) => nt.storage.get(key));
    const hasList = typeof nt.notify.list === "function";
    if (!hasList && scheduledReminders && JSON.stringify(plan) === JSON.stringify(scheduledReminders)) return;
    const known = await knownReminders(nt.notify, scheduledReminders);
    const { cancelIds, schedule } = diffReminders(known, plan);
    if (!cancelIds.length && !schedule.length) {
      scheduledReminders = plan.map((item) => ({ ...item }));
      return;
    }
    const ok = await applyReminderDiff(nt.notify, { cancelIds, schedule });
    if (ok) scheduledReminders = plan.map((item) => ({ ...item }));
  } catch {
    /* 通知排程失败不拖垮插件 */
  }
}

/** 关掉提醒时把本设备排过的都取消。 */
async function cancelReminders() {
  try {
    const prev = scheduledReminders;
    scheduledReminders = null;
    if (!nt.context.can.notify) return;
    const plan = await buildReminderPlan(lang, reminder, rota, (key) => nt.storage.get(key));
    const known = await knownReminders(nt.notify, prev);
    const ids = new Set<string>();
    if (known) for (const item of known) ids.add(item.id);
    else for (const item of plan) ids.add(item.id);
    for (const id of ids) {
      try {
        await nt.notify.cancel(id);
      } catch {
        /* 没排过 */
      }
    }
  } catch {
    /* 取消失败不拖垮插件 */
  }
}

async function changeShift(anchor: Element) {
  const names = shifts.map((s) => s.name);
  if (!names.length) return;
  const name = await nt.ui.choose(
    names.map((n) => ({ value: n, label: n })),
    { at: anchor },
  );
  if (!name) return;
  const next: MonthData = { ...month };
  const current = next[selected] ?? [];
  next[selected] = current.length ? [name, ...current.slice(1)] : [name];
  await saveMonth(next);
  render();
  syncPresenceSoon();
  void syncReminders();
}

async function fillMonth() {
  const next = rota;
  if (!next.anchor || !next.order.length) return;
  const plan = (date: string) => next.order[mod(diffDays(next.anchor, date), next.order.length)];

  const months: { key: string; dates: string[] }[] = [];
  for (let i = 0; i < 12; i++) {
    const first = new Date(monthDate.getFullYear(), monthDate.getMonth() + i, 1);
    const y = first.getFullYear();
    const m = first.getMonth();
    const last = new Date(y, m + 1, 0).getDate();
    const dates: string[] = [];
    for (let d = 1; d <= last; d++) dates.push(`${y}-${pad(m + 1)}-${pad(d)}`);
    months.push({ key: monthKeyOf(y, m), dates });
  }

  const todayStr = ymd(new Date());
  const stored = new Map<string, MonthData>();
  let missing = 0;
  let stale = 0;
  for (const mo of months) {
    const raw = await nt.storage.get(mo.key);
    const data = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as unknown as MonthData) : {};
    stored.set(mo.key, data);
    for (const date of mo.dates) {
      if (date < todayStr) continue;
      if (!data[date]?.length) missing++;
      else if (data[date][0] !== plan(date)) stale++;
    }
  }

  if (!missing && !stale) {
    await saveRota(next);
    await nt.ui.toast(L().already);
    return;
  }
  if (stale) {
    const ok = await nt.ui.confirm(L().stale(stale));
    if (!ok) return;
  }

  let wrote = 0;
  for (const mo of months) {
    const data: MonthData = { ...(stored.get(mo.key) ?? {}) };
    let changed = false;
    for (const date of mo.dates) {
      if (date < todayStr) continue;
      const current = data[date];
      if (!current?.length) {
        data[date] = [plan(date)];
        changed = true;
        wrote++;
      } else if (current[0] !== plan(date)) {
        data[date] = [plan(date)];
        changed = true;
        wrote++;
      }
    }
    if (changed) await nt.storage.set(mo.key, data as never);
  }
  await saveRota(next);
  await loadMonth();
  render();
  syncPresenceSoon();
  await nt.ui.toast(L().filled(wrote));
  void syncReminders();
}

async function saveRota(next: Rota) {
  rota = { anchor: next.anchor, order: next.order, v: 2 };
  await nt.storage.set("rota", { anchor: rota.anchor, order: rota.order, v: 2 });
}

nt.on("context", () => {
  lang = nt.context.language;
  // 左栏里点了一天（nt.context.item 是日期）：跳到那个月、选中那天
  if (!placeSettings && applyItemJump()) {
    void loadMonth().then(render);
    return;
  }
  render();
});
run(boot());
if (!placeSettings) {
  // 新版规范：不短于 1 分钟的兜底，其余靠宿主事件与回到前台触发；跨天也在这一拍里发现
  setInterval(() => void pollStorage(), 60 * 1000);
  nt.on("data", () => void pollStorage());
  window.addEventListener("focus", () => void pollStorage());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void pollStorage();
  });
}
