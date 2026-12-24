/** 「接下来」顶部周条的天气：7 天预报，数据源同 NextTodo 天气插件——Open-Meteo（免费、无需密钥）。
 * 后台每 30 分钟刷新一次缓存；面板只读缓存，不自己发请求。没选城市时不显示天气，只显示班次。 */

export interface WeatherPlace {
  name: string;
  adm?: string;
  lat: number;
  lon: number;
}

export interface WeatherDay {
  date: string;
  code: number;
  tmin: number;
  tmax: number;
}

export interface WeatherCache {
  /** 哪个城市（经纬度）取的，换城市后旧缓存自动不用。 */
  key: string;
  fetchedAt: number;
  days: WeatherDay[];
}

export const WEATHER_PLACE_KEY = "wxPlace";
export const WEATHER_CACHE_KEY = "wxCache";

const TTL = 30 * 60 * 1000;
const FORECAST = "https://api.open-meteo.com/v1/forecast";
const GEOCODE = "https://geocoding-api.open-meteo.com/v1/search";
const REVERSE = "https://api.bigdatacloud.net/data/reverse-geocode-client";

const pad = (n: number) => String(n).padStart(2, "0");
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function placeKeyOf(place: WeatherPlace): string {
  return `${place.lat.toFixed(3)},${place.lon.toFixed(3)}`;
}

export function parsePlace(raw: unknown): WeatherPlace | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const p = raw as Partial<WeatherPlace>;
  if (typeof p.name !== "string" || !p.name) return null;
  if (typeof p.lat !== "number" || !Number.isFinite(p.lat) || Math.abs(p.lat) > 90) return null;
  if (typeof p.lon !== "number" || !Number.isFinite(p.lon) || Math.abs(p.lon) > 180) return null;
  return { name: p.name, adm: typeof p.adm === "string" && p.adm ? p.adm : undefined, lat: p.lat, lon: p.lon };
}

export function parseCache(raw: unknown): WeatherCache | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const c = raw as Partial<WeatherCache>;
  if (typeof c.key !== "string" || typeof c.fetchedAt !== "number" || !Array.isArray(c.days)) return null;
  const days: WeatherDay[] = [];
  for (const d of c.days) {
    if (!d || typeof d.date !== "string") continue;
    days.push({ date: d.date, code: Number(d.code) || 0, tmin: Number(d.tmin) || 0, tmax: Number(d.tmax) || 0 });
  }
  return { key: c.key, fetchedAt: c.fetchedAt, days };
}

export async function readPlace(): Promise<WeatherPlace | null> {
  return parsePlace(await nt.storage.get(WEATHER_PLACE_KEY));
}

export async function readCache(): Promise<WeatherCache | null> {
  return parseCache(await nt.storage.get(WEATHER_CACHE_KEY));
}

async function getJson(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

export interface CityResult {
  name: string;
  adm: string;
  lat: number;
  lon: number;
}

/** 按城市名查经纬度（Open-Meteo Geocoding，免费）。 */
export async function lookupCities(keyword: string): Promise<CityResult[]> {
  const lang = nt.context.language === "en" ? "en" : "zh";
  const url = `${GEOCODE}?name=${encodeURIComponent(keyword)}&count=6&language=${lang}&format=json`;
  const json = await getJson(url);
  const results = Array.isArray(json.results) ? (json.results as Record<string, unknown>[]) : [];
  const out: CityResult[] = [];
  for (const r of results) {
    const name = typeof r.name === "string" ? r.name : "";
    const lat = Number(r.latitude);
    const lon = Number(r.longitude);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const adm = [typeof r.admin1 === "string" ? r.admin1 : "", typeof r.country === "string" ? r.country : ""].filter(Boolean).join(" · ");
    out.push({ name, adm, lat, lon });
  }
  return out;
}

/** 把设备大致位置（坐标）反查成城市名；失败时退回坐标文字。 */
export async function reverseGeocode(lat: number, lon: number): Promise<string> {
  try {
    const lang = nt.context.language === "en" ? "en" : "zh";
    const json = await getJson(`${REVERSE}?latitude=${lat}&longitude=${lon}&localityLanguage=${lang}`);
    const name = (typeof json.city === "string" && json.city) || (typeof json.locality === "string" && json.locality) || (typeof json.principalSubdivision === "string" && json.principalSubdivision) || "";
    return name || `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
  } catch {
    return `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
  }
}

async function fetchDays(place: WeatherPlace): Promise<WeatherDay[]> {
  const url =
    `${FORECAST}?latitude=${place.lat}&longitude=${place.lon}` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=${encodeURIComponent("auto")}&forecast_days=7`;
  const json = await getJson(url);
  const daily = (json.daily && typeof json.daily === "object" ? json.daily : {}) as Record<string, unknown>;
  const times = Array.isArray(daily.time) ? daily.time : [];
  const codes = Array.isArray(daily.weather_code) ? daily.weather_code : [];
  const tmax = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max : [];
  const tmin = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min : [];
  const days: WeatherDay[] = [];
  for (let i = 0; i < times.length && i < 7; i++) {
    const date = times[i];
    if (typeof date !== "string") continue;
    days.push({
      date,
      code: Math.round(Number(codes[i]) || 0),
      tmin: Number.isFinite(Number(tmin[i])) ? Number(tmin[i]) : 0,
      tmax: Number.isFinite(Number(tmax[i])) ? Number(tmax[i]) : 0,
    });
  }
  return days;
}

/** 有城市、缓存过期（30 分钟）或跨天、或指定 force 时，取一次 7 天预报写进缓存。失败保留旧缓存。 */
export async function refreshWeather(force = false): Promise<void> {
  try {
    const place = await readPlace();
    if (!place) return;
    const cache = await readCache();
    const key = placeKeyOf(place);
    const fresh = cache && cache.key === key && cache.days[0]?.date === todayStr() && Date.now() - cache.fetchedAt < TTL;
    if (!force && fresh) return;
    const days = await fetchDays(place);
    if (!days.length) return;
    const payload: WeatherCache = { key, fetchedAt: Date.now(), days };
    await nt.storage.set(WEATHER_CACHE_KEY, payload as never);
  } catch {
    /* 离线或接口出错：保留旧缓存，下次再试 */
  }
}

export type WeatherKind = "sunny" | "partly" | "cloudy" | "rain" | "storm" | "snow" | "fog";

/** WMO 天气代码 → 图标一类。 */
export function kindOf(code: number): WeatherKind {
  if (code === 0 || code === 1) return "sunny";
  if (code === 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "rain";
  if (code >= 61 && code <= 67) return "rain";
  if (code >= 71 && code <= 77) return "snow";
  if (code >= 80 && code <= 82) return "rain";
  if (code >= 85 && code <= 86) return "snow";
  if (code >= 95 && code <= 99) return "storm";
  return "cloudy";
}

const TEXT_ZH: Record<number, string> = {
  0: "晴",
  1: "晴间多云",
  2: "多云",
  3: "阴",
  45: "雾",
  48: "雾",
  51: "毛毛雨",
  53: "毛毛雨",
  55: "毛毛雨",
  56: "冻毛毛雨",
  57: "冻毛毛雨",
  61: "小雨",
  63: "中雨",
  65: "大雨",
  66: "冻雨",
  67: "冻雨",
  71: "小雪",
  73: "中雪",
  75: "大雪",
  77: "雪粒",
  80: "阵雨",
  81: "阵雨",
  82: "强阵雨",
  85: "阵雪",
  86: "阵雪",
  95: "雷阵雨",
  96: "雷阵雨伴冰雹",
  99: "雷阵雨伴冰雹",
};

const TEXT_EN: Record<number, string> = {
  0: "Clear",
  1: "Mostly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Fog",
  51: "Drizzle",
  53: "Drizzle",
  55: "Drizzle",
  56: "Freezing drizzle",
  57: "Freezing drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Freezing rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Showers",
  81: "Showers",
  82: "Heavy showers",
  85: "Snow showers",
  86: "Snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Thunderstorm with hail",
};

export function weatherText(code: number, lang: "zh" | "en"): string {
  const map = lang === "en" ? TEXT_EN : TEXT_ZH;
  return map[code] ?? (lang === "en" ? "Cloudy" : "多云");
}

/** 细线条天气图标（stroke 跟随 currentColor）。 */
export function weatherGlyph(kind: WeatherKind): string {
  const s = `fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
  switch (kind) {
    case "sunny":
      return `<svg viewBox="0 0 24 24" ${s}><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></svg>`;
    case "partly":
      return `<svg viewBox="0 0 24 24" ${s}><circle cx="8.5" cy="8" r="3"/><path d="M8.5 2.8v1.6M3.3 8h1.6M4.6 4.1l1.1 1.1M12.4 4.1l-1.1 1.1"/><path d="M8 18.5a3.6 3.6 0 0 1 3.6-3.6 4.6 4.6 0 0 1 8.4 2 2.9 2.9 0 0 1-.8 5.6H10.6A3.4 3.4 0 0 1 8 18.5Z" fill="var(--nt-surface)"/></svg>`;
    case "cloudy":
      return `<svg viewBox="0 0 24 24" ${s}><path d="M6.6 18.5a3.8 3.8 0 0 1 3.8-3.8 4.9 4.9 0 0 1 9 2.1 3 3 0 0 1-.8 5.9H9.3a3.5 3.5 0 0 1-2.7-4.2Z"/></svg>`;
    case "rain":
      return `<svg viewBox="0 0 24 24" ${s}><path d="M6.6 15.6a3.8 3.8 0 0 1 3.8-3.8 4.9 4.9 0 0 1 9 2.1 3 3 0 0 1-.8 5.9H9.3a3.5 3.5 0 0 1-2.7-4.2Z" fill="var(--nt-surface)"/><path d="M9 19.3l-1 2.2M12.6 19.3l-1 2.2M16.2 19.3l-1 2.2"/></svg>`;
    case "storm":
      return `<svg viewBox="0 0 24 24" ${s}><path d="M6.6 15.6a3.8 3.8 0 0 1 3.8-3.8 4.9 4.9 0 0 1 9 2.1 3 3 0 0 1-.8 5.9H9.3a3.5 3.5 0 0 1-2.7-4.2Z" fill="var(--nt-surface)"/><path d="M12.8 18l-1.6 2.4h1.5l-.6 2.4 2.6-3.2h-1.5l.6-1.6Z" fill="currentColor" stroke="none"/></svg>`;
    case "snow":
      return `<svg viewBox="0 0 24 24" ${s}><path d="M6.6 15.6a3.8 3.8 0 0 1 3.8-3.8 4.9 4.9 0 0 1 9 2.1 3 3 0 0 1-.8 5.9H9.3a3.5 3.5 0 0 1-2.7-4.2Z" fill="var(--nt-surface)"/><path d="M9 20h.01M12.6 21.2h.01M16.2 20h.01"/></svg>`;
    default:
      return `<svg viewBox="0 0 24 24" ${s}><path d="M4 8h12M3 12h16M5 16h12M8 20h8"/></svg>`;
  }
}

/** 图标颜色：晴偏黄、雨偏主色、雷偏红。 */
export function weatherTint(kind: WeatherKind): string {
  switch (kind) {
    case "sunny":
      return "var(--nt-warn)";
    case "partly":
      return "color-mix(in srgb, var(--nt-warn) 60%, var(--nt-primary))";
    case "rain":
      return "var(--nt-primary)";
    case "storm":
      return "var(--nt-error)";
    case "snow":
      return "color-mix(in srgb, var(--nt-primary) 45%, var(--nt-text-variant))";
    default:
      return "var(--nt-text-variant)";
  }
}