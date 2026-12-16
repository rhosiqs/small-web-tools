import {
  clampChroma,
  clampRgb,
  converter,
  formatHex,
  formatHex8,
  parse,
  type Rgb,
  wcagContrast,
} from 'culori';

const toRgb = converter('rgb');
const toHsl = converter('hsl');
const toHsv = converter('hsv');
const toOklch = converter('oklch');
const toLab = converter('lab');

export interface Hsv {
  h: number;
  s: number;
  v: number;
}

/** Any CSS colour (hex, rgb, hsl, hwb, lab, lch, oklab, oklch, named) to clamped sRGB, or null. */
export function parseColor(input: string): Rgb | null {
  const text = input.trim();
  if (!text) return null;
  const bare = /^[0-9a-f]{3,4}$|^[0-9a-f]{6}$|^[0-9a-f]{8}$/i.test(text) ? `#${text}` : text;
  const parsed = parse(bare);
  if (!parsed) return null;
  const rgb = clampRgb(toRgb(parsed));
  return { ...rgb, mode: 'rgb' };
}

const round = (value: number, digits = 0) => {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
};
const pct = (value: number | undefined, digits = 0) => `${round((value ?? 0) * 100, digits)}%`;

export type FormatId = 'hex' | 'rgb' | 'hsl' | 'hsb' | 'cmyk' | 'oklch' | 'lab';
export const FORMATS: readonly FormatId[] = ['hex', 'rgb', 'hsl', 'hsb', 'cmyk', 'oklch', 'lab'];

export function formatAll(color: Rgb): Record<FormatId, string> {
  const alpha = color.alpha !== undefined && color.alpha < 1 ? color.alpha : undefined;
  const slashAlpha = alpha === undefined ? '' : ` / ${pct(alpha)}`;
  const hsl = toHsl(color);
  const hsv = toHsv(color);
  const ok = toOklch(color);
  const lab = toLab(color);
  const channels = [color.r, color.g, color.b].map((c) => Math.round(c * 255));
  const k = 1 - Math.max(color.r, color.g, color.b);
  const cmyk =
    k >= 1
      ? [0, 0, 0, 100]
      : [color.r, color.g, color.b].map((c) => ((1 - c - k) / (1 - k)) * 100).concat(k * 100);
  return {
    hex: (alpha === undefined ? formatHex(color) : formatHex8(color)).toUpperCase(),
    rgb: `rgb(${channels.join(' ')}${slashAlpha})`,
    hsl: `hsl(${round(hsl.h ?? 0)} ${pct(hsl.s)} ${pct(hsl.l)}${slashAlpha})`,
    hsb: `${round(hsv.h ?? 0)}°, ${pct(hsv.s)}, ${pct(hsv.v)}`,
    cmyk: cmyk.map((value) => `${round(value)}%`).join(', '),
    oklch: `oklch(${pct(ok.l, 1)} ${round(ok.c, 3)} ${round(ok.h ?? 0, 1)}${slashAlpha})`,
    lab: `${round(lab.l, 1)}, ${round(lab.a, 1)}, ${round(lab.b, 1)}`,
  };
}

export function hsvOf(color: Rgb): Hsv {
  const hsv = toHsv(color);
  return { h: hsv.h ?? 0, s: hsv.s, v: hsv.v };
}

export function fromHsv({ h, s, v }: Hsv): Rgb {
  return { ...clampRgb(toRgb({ mode: 'hsv', h, s, v })), mode: 'rgb' };
}

export function hexOf(color: Rgb) {
  return formatHex(color).toUpperCase();
}

export type Grade = 'AAA' | 'AA' | 'AA-large' | 'fail';
export function contrast(foreground: Rgb, background: string): { ratio: number; grade: Grade } {
  const ratio = wcagContrast({ ...foreground, alpha: 1 }, background);
  const grade: Grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA-large' : 'fail';
  return { ratio, grade };
}

/** WCAG 2.2 thresholds: 1.4.3 (AA) and 1.4.6 (AAA) for text, 1.4.11 (AA) for UI components. */
export const CHECKS = [
  { id: 'normal', aa: 4.5, aaa: 7 },
  { id: 'large', aa: 3, aaa: 4.5 },
  { id: 'ui', aa: 3, aaa: null },
] as const;
export type CheckId = (typeof CHECKS)[number]['id'];

/** The ratio shown to people, truncated so 4.499 never reads as a passing 4.50. */
export function shownRatio(ratio: number) {
  return (Math.floor(ratio * 100) / 100).toFixed(2);
}

/** Tints and shades at fixed HSL lightness steps, with the colour itself in the middle. */
export function scale(color: Rgb): { hex: string; self: boolean }[] {
  const hsl = toHsl(color);
  const steps = [0.95, 0.85, 0.75, 0.65, 0.55, -1, 0.4, 0.3, 0.22, 0.15, 0.08];
  return steps.map((l) =>
    l < 0
      ? { hex: hexOf(color), self: true }
      : { hex: hexOf(clampRgb(toRgb({ mode: 'hsl', h: hsl.h ?? 0, s: hsl.s, l }))), self: false },
  );
}

/** Neutral column of the swatch grid, white to black. */
const NEUTRALS = ['#FFFFFF', '#D9D9D9', '#A6A6A6', '#737373', '#404040', '#000000'];
/** OKLCH hues of the other nine columns: red, orange, amber, green, teal, cyan, blue, violet, pink. */
const SWATCH_HUES = [25, 55, 85, 140, 180, 220, 262, 300, 350];
/** Rows from light to dark, so every column reads as tints and shades of one colour. */
const SWATCH_LIGHTNESS = [0.95, 0.86, 0.75, 0.63, 0.5, 0.37];

/**
 * Fixed swatches like an office suite's colour menu: 6 rows × 10 columns, each column one hue
 * from light to dark (the first is greys), each colour as vivid as sRGB allows at that lightness.
 */
export const SWATCH_ROWS: string[][] = SWATCH_LIGHTNESS.map((l, row) => [
  NEUTRALS[row]!,
  ...SWATCH_HUES.map((h) => hexOf(clampRgb(toRgb(clampChroma({ mode: 'oklch', l, c: 0.25, h }, 'oklch'))))),
]);

/** Ten strong standard colours, one click each. */
export const STANDARD_SWATCHES = [
  '#C00000',
  '#FF0000',
  '#FFC000',
  '#FFFF00',
  '#92D050',
  '#00B050',
  '#00B0F0',
  '#0070C0',
  '#002060',
  '#7030A0',
];
