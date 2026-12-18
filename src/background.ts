import { applyReminderDiff, buildReminderPlan, diffReminders, knownReminders } from "./reminder-plan";
import type { PlannedReminder } from "./reminder-plan";

/** 后台（NextTodo 开着时的隐藏帧）：定期把「前一天提醒」往后补排，不用打开插件页也能每天续上。 */
const INTERVAL = 30 * 60 * 1000;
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

async function tick() {
  try {
    if (!nt.context.can.notify) return;
    const rawRem = await nt.storage.get("reminder");
    let on = false;
    let time = "20:00";
    if (rawRem && typeof rawRem === "object" && !Array.isArray(rawRem)) {
      const r = rawRem as { on?: unknown; time?: unknown };
      on = r.on === true;
      if (typeof r.time === "string" && /^\d{2}:\d{2}$/.test(r.time)) time = r.time;
    }
    if (!on) {
      if (wasOn || !checkedOff) {
        wasOn = false;
        checkedOff = true;
        await cancelKnown();
      }
      return;
    }
    wasOn = true;
    checkedOff = false;
    const rawRota = await nt.storage.get("rota");
    let anchor = "";
    let order: string[] = [];
    if (rawRota && typeof rawRota === "object" && !Array.isArray(rawRota)) {
      const rr = rawRota as { anchor?: unknown; order?: unknown };
      if (typeof rr.anchor === "string" && Array.isArray(rr.order)) {
        anchor = rr.anchor;
        order = rr.order.map(String);
      }
    }
    const plan = await buildReminderPlan(
      nt.context.language,
      { on: true, time },
      { anchor, order },
      (key) => nt.storage.get(key),
    );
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

void tick();
setInterval(() => void tick(), INTERVAL);
nt.on("context", () => void tick());
