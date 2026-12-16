/** 班次颜色：沿用 NextTodo 的调色板色值与自定义取色逻辑。 */
export interface ColorPreset {
  hex: string;
  zh: string;
  en: string;
}

export const COLOR_PRESETS: ColorPreset[] = [
  { hex: "#f52027", zh: "红", en: "Red" },
  { hex: "#fb7c05", zh: "橙", en: "Orange" },
  { hex: "#f1a201", zh: "琥珀", en: "Amber" },
  { hex: "#e5d513", zh: "黄", en: "Yellow" },
  { hex: "#96d507", zh: "草绿", en: "Lime" },
  { hex: "#05b047", zh: "绿", en: "Green" },
  { hex: "#0eb09e", zh: "青绿", en: "Teal" },
  { hex: "#03b5e4", zh: "青", en: "Cyan" },
  { hex: "#2071f3", zh: "蓝", en: "Blue" },
  { hex: "#5e44e6", zh: "靛蓝", en: "Indigo" },
  { hex: "#a23de4", zh: "紫", en: "Purple" },
  { hex: "#f43d99", zh: "粉", en: "Pink" },
  { hex: "#8c5c3a", zh: "棕", en: "Brown" },
  { hex: "#868686", zh: "灰", en: "Gray" },
];

export const DEFAULT_CUSTOM_COLOR = "#2071f3";

export const HEX_COLOR = /^#[0-9a-f]{6}$/;

/** 取色器的渐变（放 JS 里设到元素上，避免检查器把主题外的固定颜色算进样式）。 */
export const RAINBOW_GRADIENT =
  "conic-gradient(#f52027, #fb7c05, #e5d513, #05b047, #03b5e4, #2071f3, #a23de4, #f43d99, #f52027)";
export const HUE_GRADIENT =
  "linear-gradient(90deg, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)";
export const SV_OVERLAY_IMAGE =
  "linear-gradient(to right, #ffffff, rgba(255, 255, 255, 0)), linear-gradient(to bottom, rgba(0, 0, 0, 0), #000000)";
export const KNOB_BORDER = "2px solid #ffffff";
export const KNOB_SHADOW = "0 0 2px rgba(0, 0, 0, 0.6)";
export const OVERLAY_BG = "rgba(0, 0, 0, 0.4)";
export const CARD_SHADOW = "0 10px 30px rgba(0, 0, 0, 0.25)";
export const CHECK_SHADOW = "0 0 2px rgba(0, 0, 0, 0.55)";

/** 把输入规范成小写 `#rrggbb`；支持带不带 #、3 位或 6 位。 */
export function normalizeHex(input: string): string | null {
  const raw = input.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toLowerCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    const full = raw
      .split("")
      .map((c) => c + c)
      .join("");
    return `#${full.toLowerCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): [number, number, number] | null {
  const h = normalizeHex(hex);
  if (!h) return null;
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** h: 0–360, s: 0–1, v: 0–1 */
export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === rr) h = ((gg - bb) / d) % 6;
    else if (max === gg) h = (bb - rr) / d + 2;
    else h = (rr - gg) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hh = ((((h % 360) + 360) % 360) / 60);
  const c = v * s;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 1) [r, g, b] = [c, x, 0];
  else if (hh < 2) [r, g, b] = [x, c, 0];
  else if (hh < 3) [r, g, b] = [0, c, x];
  else if (hh < 4) [r, g, b] = [0, x, c];
  else if (hh < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = v - c;
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 跟 NextTodo 一样：跟白色的对比度低于 2.2 就用深色字，否则白字。 */
export function inkFor(hex: string): string {
  const l = luminance(hex);
  return 1.05 / (l + 0.05) < 2.2 ? "#171d1a" : "#ffffff";
}
