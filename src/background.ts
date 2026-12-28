import { applyReminderDiff, buildReminderPlan, diffReminders, knownReminders } from "./reminder-plan";
import type { PlannedReminder } from "./reminder-plan";
import { parseReminder, parseRota } from "./schedule";
import { syncPresence } from "./presence";
import { refreshWeather } from "./weather";

/** 后台（NextTodo 开着时的隐藏帧）：定期把「前一天提醒」往后补排，不用打开插件页也能每天续上；
 * 同时把日历标记、卡片、左栏的班次和存储里的数据对齐（只写有变化的部分）。 */
const REMINDER_INTERVAL = 30 * 60 * 1000;
/** 宿主规定后台定时器不短于 1 分钟。 */
const PRESENCE_INTERVAL = 60 * 1000;
/** 这个帧上次成功排好的提醒（和计划逐条比对，只补缺 / 改掉的）；null = 还不知道。 */
let scheduled: PlannedReminder[] | null = null;
let wasOn = false;
let checkedOff = false;

async function cancelKnown() {
  const ids = new Set<string>();
  if (scheduled) for (const item of scheduled) ids.add(item.id);
  const known = await knownReminders(nt.notify, null);
  if (known) for (const item of known) ids.add(item.id);
  scheduled = null;
  for (const id of ids) {
    try {
      await nt.notify.cancel(id);
    } catch {
      /* 没排过 */
    }
  }
}

async function tickReminders() {
  try {
    if (!nt.context.can.notify) return;
    const reminder = parseReminder(await nt.storage.get("reminder"));
    if (!reminder.on) {
      if (wasOn || !checkedOff) {
        wasOn = false;
        checkedOff = true;
        await cancelKnown();
      }
      return;
    }
    wasOn = true;
    checkedOff = false;
    const stored = parseRota(await nt.storage.get("rota"));
    const rota = stored && stored.anchor ? stored : { anchor: "", order: [] };
    const plan = await buildReminderPlan(nt.context.language, reminder, { anchor: rota.anchor, order: rota.order }, (key) => nt.storage.get(key));
    const hasList = typeof nt.notify.list === "function";
    if (!hasList && scheduled && JSON.stringify(plan) === JSON.stringify(scheduled)) return;
    const known = await knownReminders(nt.notify, scheduled);
    const { cancelIds, schedule } = diffReminders(known, plan);
    if (!cancelIds.length && !schedule.length) {
      scheduled = plan.map((item) => ({ ...item }));
      return;
    }
    const ok = await applyReminderDiff(nt.notify, { cancelIds, schedule });
    if (ok) scheduled = plan.map((item) => ({ ...item }));
  } catch {
    /* 后台续排失败不影响应用 */
  }
}

function tickPresence() {
  void syncPresence().catch(() => undefined);
}

function tickWeather() {
  // 缓存 30 分钟内不重复请求；没选城市时什么都不做
  void refreshWeather().catch(() => undefined);
}

function tickAll() {
  void tickReminders();
  tickPresence();
  tickWeather();
}

tickAll();
setInterval(() => void tickReminders(), REMINDER_INTERVAL);
setInterval(tickPresence, PRESENCE_INTERVAL);
setInterval(tickWeather, 30 * 60 * 1000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) tickAll();
});
window.addEventListener("online", tickAll);
nt.on("context", tickAll);
// 1.7 起宿主会在小组件需要重画时唤醒后台，跨午夜或通知到期后立即重发今天/明天的内容。
nt.on("card.refresh", () => tickPresence());
