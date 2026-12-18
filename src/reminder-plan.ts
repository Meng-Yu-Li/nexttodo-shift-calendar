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

/** 移植自宿主/上次计划里的一条已排通知（只用到这几个字段）。 */
export interface ScheduledReminder {
  id: string;
  at: number;
  title: string;
  body?: string;
}

/** 宿主 `nt.notify` 里我们用到的方法；`list` 是接口 1.2 起才有的，旧宿主上不存在。 */
export interface ReminderNotifyLike {
  schedule(n: PlannedReminder): Promise<void>;
  cancel(id: string): Promise<void>;
  list?: () => Promise<{ id: string; at: number; title?: string; body?: string }[]>;
}

/** 设备上还排着的「r:」提醒：宿主支持 `notify.list`（接口 1.2 起）就以宿主为准，否则用 fallback。 */
export async function knownReminders(
  notify: ReminderNotifyLike,
  fallback: ScheduledReminder[] | null,
): Promise<ScheduledReminder[] | null> {
  if (typeof notify.list === "function") {
    try {
      const all = await notify.list();
      if (Array.isArray(all)) {
        return all
          .filter((n) => typeof n?.id === "string" && n.id.startsWith("r:"))
          .map((n) => ({
            id: n.id,
            at: typeof n.at === "number" ? n.at : 0,
            title: typeof n.title === "string" ? n.title : "",
            body: typeof n.body === "string" ? n.body : undefined,
          }));
      }
    } catch {
      /* 查询失败就用 fallback */
    }
  }
  return fallback;
}

export interface ReminderDiff {
  cancelIds: string[];
  schedule: PlannedReminder[];
}

/** 对比已排的与想要的：只取消多出来的，只排缺失或内容变了的。`have` 为 null（不知道排了什么）时全部重排。 */
export function diffReminders(have: ScheduledReminder[] | null, plan: PlannedReminder[]): ReminderDiff {
  if (have === null) return { cancelIds: [], schedule: plan.slice() };
  const byId = new Map<string, ScheduledReminder>();
  for (const item of have) byId.set(item.id, item);
  const wanted = new Set(plan.map((item) => item.id));
  const cancelIds: string[] = [];
  for (const item of have) if (!wanted.has(item.id)) cancelIds.push(item.id);
  const schedule: PlannedReminder[] = [];
  for (const item of plan) {
    const old = byId.get(item.id);
    if (old && old.at === item.at && old.title === item.title && (old.body ?? "") === item.body) continue;
    schedule.push(item);
  }
  return { cancelIds, schedule };
}

/** 按差量真正写通知：先取消多出来的（取消不存在的失败不算错），再排缺失/变了的；排程失败就停，返回是否全部成功。 */
export async function applyReminderDiff(notify: ReminderNotifyLike, diff: ReminderDiff): Promise<boolean> {
  for (const id of diff.cancelIds) {
    try {
      await notify.cancel(id);
    } catch {
      /* 没排过 */
    }
  }
  for (const item of diff.schedule) {
    try {
      await notify.schedule(item);
    } catch {
      return false;
    }
  }
  return true;
}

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
