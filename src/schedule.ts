/** 排班的数据模型、读取与日期计算：主页面、面板、后台共用这一份。 */

/** 宿主标记的四种颜色。 */
export type MarkColor = "primary" | "error" | "warn" | "neutral";

/** 宿主文件夹/左栏的颜色：14 个预置名或 `#rrggbb`。 */
export type FolderColorName =
  | "red"
  | "orange"
  | "amber"
  | "yellow"
  | "lime"
  | "green"
  | "teal"
  | "cyan"
  | "blue"
  | "indigo"
  | "purple"
  | "pink"
  | "brown"
  | "gray"
  | `#${string}`;

export type Tone = "primary" | "success" | "warn" | "error" | "chart1" | "chart2" | "chart3" | "chart4" | "chart5";

export const TONES: Tone[] = ["primary", "success", "warn", "error", "chart1", "chart2", "chart3", "chart4", "chart5"];

export interface Shift {
  name: string;
  tone: Tone;
  /** 自定义颜色 `#rrggbb`；没有时用 tone 对应的主题色。 */
  color?: string;
  /** 算进「上班」进度条；其余算休息。 */
  work: boolean;
  /** 进设置页时的原名（只在本次设置草稿里用，不存盘）。 */
  orig?: string;
}

export interface Rota {
  anchor: string;
  order: string[];
  v?: number;
}

/** 前一天提醒明天的班次：开关 + 提醒时间（HH:MM）。 */
export interface Reminder {
  on: boolean;
  time: string;
}

/** 一个月的排班：`2026-12-12` → 当天班次名，最多两条。 */
export type MonthData = Record<string, string[]>;

export const MAX_SHIFTS = 12;
export const HEX_COLOR = /^#[0-9a-f]{6}$/;
export const DEFAULT_ORDER = ["白班", "夜班", "休息"];
export const PRESETS: Shift[] = [
  { name: "白班", tone: "warn", work: true },
  { name: "夜班", tone: "error", work: true },
  { name: "休息", tone: "chart5", work: false },
];

/** 旧版本（含旧版示例班次）没存 work，按老规则补。 */
const LEGACY_WORK = new Set(["白班", "夜班", "监护"]);

export const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86400000);
export const mod = (n: number, m: number) => ((n % m) + m) % m;
export const monthKeyOf = (y: number, m: number) => `d${y}-${pad(m + 1)}`;
export const MONTH_KEY = /^d\d{4}-\d{2}$/;
export const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** 给日期加 n 天，返回 `YYYY-MM-DD`。 */
export function addDays(date: string, n: number): string {
  const d = parse(date);
  return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** 这个月结束的日子（最后一天），`YYYY-MM-DD`。 */
export function monthEnd(year: number, month: number): string {
  return ymd(new Date(year, month + 1, 0));
}

export function toMonth(raw: unknown): MonthData {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as MonthData) : {};
}

/** 存盘用的干净班次（去掉不存盘的 orig）。 */
export function cleanShift(s: Shift): Shift {
  return s.color
    ? { name: s.name, tone: s.tone, color: s.color, work: s.work }
    : { name: s.name, tone: s.tone, work: s.work };
}

/** 把存储里读到的班次整理成可用的一份；`dirty` 表示有旧数据被补全，应写回。 */
export function parseShifts(raw: unknown): { shifts: Shift[]; dirty: boolean } {
  if (!Array.isArray(raw) || !raw.length) return { shifts: PRESETS.map((s) => ({ ...s })), dirty: false };
  let dirty = false;
  const shifts: Shift[] = [];
  for (const item of raw as Partial<Shift>[]) {
    if (!item || typeof item.name !== "string" || typeof item.tone !== "string") continue;
    const work = typeof item.work === "boolean" ? item.work : LEGACY_WORK.has(item.name);
    if (typeof item.work !== "boolean") dirty = true;
    const tone = TONES.includes(item.tone as Tone) ? (item.tone as Tone) : "chart5";
    const color = typeof item.color === "string" ? item.color.toLowerCase() : "";
    if (item.color !== undefined && !HEX_COLOR.test(color)) dirty = true;
    shifts.push(HEX_COLOR.test(color) ? { name: item.name, tone, color, work } : { name: item.name, tone, work });
  }
  return shifts.length ? { shifts, dirty } : { shifts: PRESETS.map((s) => ({ ...s })), dirty };
}

export function parseRota(raw: unknown): Rota | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Partial<Rota>;
  if (typeof r.anchor !== "string" || !Array.isArray(r.order)) return null;
  return { anchor: r.anchor, order: r.order.map(String), v: typeof r.v === "number" ? r.v : undefined };
}

export function parseReminder(raw: unknown): Reminder {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const r = raw as { on?: unknown; time?: unknown };
    return {
      on: r.on === true,
      time: typeof r.time === "string" && /^\d{2}:\d{2}$/.test(r.time) ? r.time : "20:00",
    };
  }
  return { on: false, time: "20:00" };
}

/** 按周期轮班推算这一天是什么班；没排过周期时是 null。 */
export function rotaShift(rota: Rota, date: string): string | null {
  if (!rota.anchor || !rota.order.length) return null;
  return rota.order[mod(diffDays(rota.anchor, date), rota.order.length)];
}

/** 这一天排了什么：先看存储里写的班，没有再按轮班推算；没有时是空数组。 */
export function shiftsOnDate(date: string, month: MonthData, rota: Rota): string[] {
  const stored = month[date];
  if (Array.isArray(stored)) {
    const names = stored.filter((n) => typeof n === "string" && n);
    if (names.length) return names;
  }
  const guess = rotaShift(rota, date);
  return guess ? [guess] : [];
}

export function shiftByName(shifts: Shift[], name: string | undefined): Shift | undefined {
  return name ? shifts.find((s) => s.name === name) : undefined;
}

export async function readShifts(): Promise<Shift[]> {
  return parseShifts(await nt.storage.get("shifts")).shifts;
}

export async function readRota(): Promise<Rota> {
  const stored = parseRota(await nt.storage.get("rota"));
  if (stored && stored.anchor) return stored;
  return { anchor: ymd(new Date()), order: DEFAULT_ORDER.slice(), v: 2 };
}

export async function readMonthOf(date: string): Promise<MonthData> {
  const [y, m] = date.split("-").map(Number);
  return toMonth(await nt.storage.get(monthKeyOf(y, m - 1)));
}

/** tone 到日历标记的颜色（宿主只给四种）。 */
const MARK_COLOR: Record<Tone, MarkColor> = {
  primary: "primary",
  success: "primary",
  warn: "warn",
  error: "error",
  chart1: "neutral",
  chart2: "neutral",
  chart3: "neutral",
  chart4: "neutral",
  chart5: "neutral",
};

/** tone 到左栏/卡片里的预置颜色。 */
const FOLDER_COLOR: Record<Tone, FolderColorName> = {
  primary: "blue",
  success: "green",
  warn: "amber",
  error: "red",
  chart1: "teal",
  chart2: "purple",
  chart3: "cyan",
  chart4: "lime",
  chart5: "gray",
};

/** 卡片里的圆点颜色，用主题变量。 */
const DOT_VAR: Record<Tone, string> = {
  primary: "var(--nt-primary)",
  success: "var(--nt-success)",
  warn: "var(--nt-warn)",
  error: "var(--nt-error)",
  chart1: "var(--nt-chart-1)",
  chart2: "var(--nt-chart-2)",
  chart3: "var(--nt-chart-3)",
  chart4: "var(--nt-chart-4)",
  chart5: "var(--nt-chart-5)",
};

export interface ShiftLook {
  /** 日历标记用的颜色。 */
  mark: MarkColor;
  /** 左栏一项的圆点颜色：用户自选的颜色优先。 */
  folder: FolderColorName;
  /** 卡片里圆点的颜色：自定义颜色是个十六进制值，否则是主题变量。 */
  dot: string;
}

/** 一个班次在宿主各处（日历标记、左栏、卡片）用的颜色。班次已删掉时按 fallback 的 tone。 */
export function lookOf(shift: Shift | undefined, fallback: Tone = "chart5"): ShiftLook {
  const tone = shift?.tone ?? fallback;
  const custom = shift?.color && HEX_COLOR.test(shift.color) ? (shift.color as `#${string}`) : undefined;
  return {
    mark: custom ? "neutral" : MARK_COLOR[tone],
    folder: custom ?? FOLDER_COLOR[tone],
    dot: custom ?? DOT_VAR[tone],
  };
}

/** 日历标记上的字：最多 4 个字。 */
export function markText(name: string): string {
  return [...name].slice(0, 4).join("");
}

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EN_WEEK_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ZH_WEEK_SHORT = ["日", "一", "二", "三", "四", "五", "六"];

/** 左栏/卡片里的一行日期，如「12月25日 周五」「Fri, Dec 25」。 */
export function dayLabel(date: string, lang: "zh" | "en"): string {
  const d = parse(date);
  if (lang === "en") return `${EN_WEEK_SHORT[d.getDay()]}, ${EN_MONTHS[d.getMonth()]} ${d.getDate()}`;
  return `${d.getMonth() + 1}月${d.getDate()}日 周${ZH_WEEK_SHORT[d.getDay()]}`;
}