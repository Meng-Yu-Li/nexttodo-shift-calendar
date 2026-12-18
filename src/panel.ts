import "./panel.css";

/** 「接下来」顶部面板：今天和明天各是什么班，一行文字、卡片同天气。 */

type MonthData = Record<string, string[]>;

interface Rota {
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

const root = document.querySelector<HTMLElement>("#week")!;
let rota: Rota = { anchor: "", order: [] };

function rotaShift(date: string): string | null {
  if (!rota.anchor || !rota.order.length) return null;
  return rota.order[mod(diffDays(rota.anchor, date), rota.order.length)];
}

function shiftOn(date: string, raw: unknown): string {
  const month = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as MonthData) : {};
  const stored = Array.isArray(month[date]) ? month[date].filter((n) => typeof n === "string" && n) : [];
  if (stored.length) return stored.join(" / ");
  return rotaShift(date) ?? "—";
}

async function render() {
  try {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayStr = ymd(today);
    const tomorrowStr = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1));
    const [rawRota, rawToday, rawTomorrow] = await Promise.all([
      nt.storage.get("rota"),
      nt.storage.get(`d${todayStr.slice(0, 7)}`),
      nt.storage.get(`d${tomorrowStr.slice(0, 7)}`),
    ]);
    if (rawRota && typeof rawRota === "object" && !Array.isArray(rawRota)) {
      const r = rawRota as { anchor?: unknown; order?: unknown };
      if (typeof r.anchor === "string" && Array.isArray(r.order)) rota = { anchor: r.anchor, order: r.order.map(String) };
    }
    const todayName = shiftOn(todayStr, rawToday);
    const tomorrowName = shiftOn(tomorrowStr, rawTomorrow);
    const lang = nt.context.language === "en" ? "en" : "zh";
    const label = lang === "en" ? "Shift calendar" : "排班日历";
    const text = lang === "en" ? `Today: ${todayName} · Tomorrow: ${tomorrowName}` : `今天：${todayName} · 明天：${tomorrowName}`;
    const card = document.createElement("div");
    card.className = "week-line";
    const labelEl = document.createElement("div");
    labelEl.className = "week-label";
    labelEl.textContent = label;
    const textEl = document.createElement("div");
    textEl.className = "week-text";
    textEl.textContent = text;
    card.append(labelEl, textEl);
    root.replaceChildren(card);
  } catch {
    /* 读不到数据时保持空白，别让面板出错 */
  }
}

void render();
setInterval(() => void render(), 60 * 1000);
nt.on("context", () => void render());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void render();
});
