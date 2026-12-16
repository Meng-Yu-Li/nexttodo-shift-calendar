import { buildReminderPlan } from "./reminder-plan";

/** 后台（NextTodo 开着时的隐藏帧）：定期把「前一天提醒」往后补排，不用打开插件页也能每天续上。 */
const INTERVAL = 30 * 60 * 1000;
let lastSig = "";
let lastIds: string[] = [];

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
      if (lastIds.length) {
        const ids = lastIds;
        lastIds = [];
        lastSig = "";
        for (const id of ids) {
          try {
            await nt.notify.cancel(id);
          } catch {
            /* 没排过 */
          }
        }
      }
      return;
    }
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
    const sig = JSON.stringify(plan);
    if (sig === lastSig) return;
    const wanted = new Set(plan.map((item) => item.id));
    for (const id of lastIds) {
      if (wanted.has(id)) continue;
      try {
        await nt.notify.cancel(id);
      } catch {
        /* 没排过 */
      }
    }
    let ok = true;
    for (const item of plan) {
      try {
        await nt.notify.schedule(item);
      } catch {
        ok = false;
        break;
      }
    }
    if (ok) {
      lastSig = sig;
      lastIds = plan.map((item) => item.id);
    }
  } catch {
    /* 后台续排失败不影响应用 */
  }
}

void tick();
setInterval(() => void tick(), INTERVAL);
nt.on("context", () => void tick());
