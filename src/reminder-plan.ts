/** 前一天提醒的排程计算：主页面和后台脚本共用。 */
export interface ReminderSetting {
  on: boolean;
  time: string;
}

export interface PlannedReminder {
  id: string;
  at: number;
  title: string;
  body: string;
}

export interface RotaInfo {
  anchor: string;
  order: string[];
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86400000);
const mod = (n: number, m: number) => ((n % m) + m) % m;

const WEEK_FULL = {
  zh: ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};
const MONTHS = {
  zh: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

/** 未来 20 天里能排的「前一天提醒」最多 15 条（NextTodo 每插件最多排队 20 条）。 */
export async function buildReminderPlan(
  lang: "zh" | "en",
  reminder: ReminderSetting,
  rota: RotaInfo,
  getMonth: (key: string) => Promise<unknown>,
): Promise<PlannedReminder[]> {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targets: string[] = [];
  for (let i = 1; i <= 20; i++) {
    targets.push(ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() + i)));
  }
  const cache = new Map<string, Record<string, string[]>>();
  for (const ds of targets) {
    const key = `d${ds.slice(0, 7)}`;
    if (cache.has(key)) continue;
    const raw = await getMonth(key);
    cache.set(key, raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, string[]>) : {});
  }
  const [hh, mm] = reminder.time.split(":").map(Number);
  const out: PlannedReminder[] = [];
  for (const ds of targets) {
    if (out.length >= 15) break;
    const stored = cache.get(`d${ds.slice(0, 7)}`)?.[ds] ?? [];
    const guess = rota.anchor && rota.order.length
      ? rota.order[mod(diffDays(rota.anchor, ds), rota.order.length)]
      : null;
    const names = stored.length ? stored : guess ? [guess] : [];
    if (!names.length) continue;
    const at = parse(ds);
    at.setDate(at.getDate() - 1);
    at.setHours(hh, mm, 0, 0);
    if (at.getTime() <= Date.now()) continue;
    const day = parse(ds);
    const weekday = WEEK_FULL[lang][day.getDay()];
    const body = lang === "zh"
      ? `${MONTHS[lang][day.getMonth()]}${day.getDate()}日 ${weekday}`
      : `${MONTHS[lang][day.getMonth()]} ${day.getDate()}, ${weekday}`;
    const title = lang === "zh" ? `明天：${names.join(" / ")}` : `Tomorrow: ${names.join(" / ")}`;
    out.push({ id: `r:${ds}`, at: at.getTime(), title, body });
  }
  return out;
}
