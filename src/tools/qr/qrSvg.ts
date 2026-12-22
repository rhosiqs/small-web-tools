/** QR codes drawn as our own SVG on top of the `qr` encoder, so every style stays scannable and exports cleanly. */
import { modeLrgb, modeRgb, useMode as registerMode, wcagContrast, wcagLuminance } from 'culori/fn';
import encodeQR, { type ErrorCorrection } from 'qr';

// Contrast only needs sRGB and its linear form; the full library registers some thirty colour spaces.
registerMode(modeRgb);
registerMode(modeLrgb);

export type DotStyle = 'square' | 'rounded' | 'dots';
export type EyeStyle = 'square' | 'rounded' | 'circle';
export const DOT_STYLES: DotStyle[] = ['square', 'rounded', 'dots'];
export const EYE_STYLES: EyeStyle[] = ['square', 'rounded', 'circle'];
export const ECC_LEVELS: ErrorCorrection[] = ['low', 'medium', 'quartile', 'high'];

export interface QrStyle {
  dots: DotStyle;
  eyes: EyeStyle;
  fg: string;
  fg2: string;
  gradient: boolean;
  bg: string;
  transparent: boolean;
  logoSize: number;
  caption: string;
  captionPosition: 'below' | 'above';
  ecc: ErrorCorrection;
  margin: number;
}

export const LOGO_SIZE = { min: 12, max: 30 } as const;
export const MARGIN = { min: 0, max: 8 } as const;

export const DEFAULT_STYLE: QrStyle = {
  dots: 'rounded',
  eyes: 'rounded',
  fg: '#1C1B18',
  fg2: '#C2410C',
  gradient: false,
  bg: '#FFFFFF',
  transparent: false,
  logoSize: 22,
  caption: '',
  captionPosition: 'below',
  ecc: 'medium',
  margin: 4,
};

export const PRESETS = {
  classic: {
    dots: 'square',
    eyes: 'square',
    fg: '#1C1B18',
    gradient: false,
    bg: '#FFFFFF',
    transparent: false,
  },
  soft: {
    dots: 'rounded',
    eyes: 'rounded',
    fg: '#1C1B18',
    gradient: false,
    bg: '#FFFFFF',
    transparent: false,
  },
  dots: { dots: 'dots', eyes: 'circle', fg: '#1D4ED8', gradient: false, bg: '#FFFFFF', transparent: false },
  branded: {
    dots: 'rounded',
    eyes: 'rounded',
    fg: '#1C1B18',
    fg2: '#C2410C',
    gradient: true,
    bg: '#FFF0C2',
    transparent: false,
    caption: 'SCAN ME',
    captionPosition: 'below',
  },
} satisfies Record<string, Partial<QrStyle>>;
export type PresetId = keyof typeof PRESETS;
export const PRESET_IDS = Object.keys(PRESETS) as PresetId[];

export function presetOf(style: QrStyle): PresetId | null {
  return (
    PRESET_IDS.find((id) =>
      Object.entries(PRESETS[id]).every(([key, value]) => style[key as keyof QrStyle] === value),
    ) ?? null
  );
}

export function qrMatrix(value: string, ecc: ErrorCorrection): boolean[][] {
  // The encoder insists on a border; drop it, since the quiet zone is drawn separately.
  const framed = encodeQR(value, 'raw', { ecc, border: 1 });
  return framed.slice(1, -1).map((row) => row.slice(1, -1));
}

const n = (value: number) => Number(value.toFixed(3));

function roundedRect(x: number, y: number, w: number, r: number): string {
  if (r <= 0) return `M${n(x)} ${n(y)}h${n(w)}v${n(w)}h${n(-w)}z`;
  const s = n(w - 2 * r);
  return `M${n(x + r)} ${n(y)}h${s}a${n(r)} ${n(r)} 0 0 1 ${n(r)} ${n(r)}v${s}a${n(r)} ${n(r)} 0 0 1 ${n(-r)} ${n(r)}h${-s}a${n(r)} ${n(r)} 0 0 1 ${n(-r)} ${n(-r)}v${-s}a${n(r)} ${n(r)} 0 0 1 ${n(r)} ${n(-r)}z`;
}

function moduleShape(x: number, y: number, style: DotStyle): string {
  if (style === 'dots') {
    const r = 0.45;
    return `M${n(x + 0.5 - r)} ${n(y + 0.5)}a${r} ${r} 0 1 0 ${n(2 * r)} 0a${r} ${r} 0 1 0 ${n(-2 * r)} 0z`;
  }
  if (style === 'rounded') return roundedRect(x + 0.04, y + 0.04, 0.92, 0.3);
  return `M${x} ${y}h1v1h-1z`;
}

const EYE_RADII: Record<EyeStyle, [number, number, number]> = {
  square: [0, 0, 0],
  rounded: [2.2, 1.4, 0.9],
  circle: [3.5, 2.5, 1.5],
};

function finder(x: number, y: number, style: EyeStyle): string {
  const [outer, hole, centre] = EYE_RADII[style];
  return (
    roundedRect(x, y, 7, outer) + roundedRect(x + 1, y + 1, 5, hole) + roundedRect(x + 2, y + 2, 3, centre)
  );
}

const escapeXml = (text: string) =>
  text.replace(
    /[<>&"']/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!,
  );

export interface BuiltSvg {
  svg: string;
  /** Size in modules, for scaling exports. */
  width: number;
  height: number;
}

/** `logo` is a data: URL the person chose; it is embedded, never fetched. */
export function buildQrSvg(matrix: boolean[][], style: QrStyle, logo: string | null = null): BuiltSvg {
  const size = matrix.length;
  const margin = style.margin;
  const caption = style.caption.trim();
  const captionSize = Math.max(2.2, size * 0.085);
  const captionBand = caption ? captionSize * 1.9 : 0;
  const width = size + margin * 2;
  const height = width + captionBand;
  const top = style.captionPosition === 'above' ? captionBand : 0;
  const inFinder = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);

  const logoSide = logo ? (size * style.logoSize) / 100 : 0;
  const centre = size / 2;
  const clear = logoSide / 2 + 0.5;
  const underLogo = (x: number, y: number) =>
    logo !== null && Math.abs(x + 0.5 - centre) < clear && Math.abs(y + 0.5 - centre) < clear;

  let modules = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!matrix[y]?.[x] || inFinder(x, y) || underLogo(x, y)) continue;
      modules += moduleShape(x, y, style.dots);
    }
  }
  const eyes = finder(0, 0, style.eyes) + finder(size - 7, 0, style.eyes) + finder(0, size - 7, style.eyes);
  const fill = style.gradient ? 'url(#qr-gradient)' : style.fg;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(width)} ${n(height)}" width="${n(width * 10)}" height="${n(height * 10)}" shape-rendering="geometricPrecision">`,
  ];
  if (style.gradient) {
    parts.push(
      `<defs><linearGradient id="qr-gradient" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${size}" y2="${size}"><stop offset="0" stop-color="${style.fg}"/><stop offset="1" stop-color="${style.fg2}"/></linearGradient></defs>`,
    );
  }
  if (!style.transparent) parts.push(`<rect width="100%" height="100%" fill="${style.bg}"/>`);
  parts.push(`<g transform="translate(${margin} ${n(margin + top)})">`);
  parts.push(`<path d="${modules}" fill="${fill}"/>`);
  parts.push(`<path d="${eyes}" fill="${fill}" fill-rule="evenodd"/>`);
  if (logo) {
    const pad = 0.4;
    const box = logoSide + pad * 2;
    const at = n(centre - box / 2);
    parts.push(
      `<rect x="${at}" y="${at}" width="${n(box)}" height="${n(box)}" rx="${n(box * 0.18)}" fill="${style.transparent ? '#FFFFFF' : style.bg}"/>`,
      `<image href="${escapeXml(logo)}" x="${n(centre - logoSide / 2)}" y="${n(centre - logoSide / 2)}" width="${n(logoSide)}" height="${n(logoSide)}" preserveAspectRatio="xMidYMid meet"/>`,
    );
  }
  parts.push('</g>');
  if (caption) {
    const y =
      style.captionPosition === 'above'
        ? captionBand * 0.62 + margin * 0.35
        : width + captionBand * 0.42 - margin * 0.35;
    parts.push(
      `<text x="${n(width / 2)}" y="${n(y)}" text-anchor="middle" dominant-baseline="middle" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-weight="800" letter-spacing="${n(captionSize * 0.06)}" font-size="${n(captionSize)}" fill="${style.fg}">${escapeXml(caption)}</text>`,
    );
  }
  parts.push('</svg>');
  return { svg: parts.join(''), width, height };
}

export type ScanLevel = 'ok' | 'warn' | 'bad';

/** Phone scanners need dark-on-light with clear contrast; light-on-dark works on many, not all. */
export function scanCheck(style: QrStyle): { level: ScanLevel; ratio: number; inverted: boolean } {
  const background = style.transparent ? '#FFFFFF' : style.bg;
  const colours = style.gradient ? [style.fg, style.fg2] : [style.fg];
  const ratio = Math.min(...colours.map((colour) => wcagContrast(colour, background)));
  const inverted = colours.some((colour) => wcagLuminance(colour) > wcagLuminance(background));
  const level: ScanLevel = ratio >= 4 && !inverted ? 'ok' : ratio >= 2.5 ? 'warn' : 'bad';
  return { level, ratio, inverted };
}

export function isStyle(value: unknown): value is QrStyle {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  const hex = (x: unknown) => typeof x === 'string' && /^#[\da-f]{6}$/i.test(x);
  return (
    DOT_STYLES.includes(v.dots as DotStyle) &&
    EYE_STYLES.includes(v.eyes as EyeStyle) &&
    hex(v.fg) &&
    hex(v.fg2) &&
    hex(v.bg) &&
    typeof v.gradient === 'boolean' &&
    typeof v.transparent === 'boolean' &&
    typeof v.logoSize === 'number' &&
    v.logoSize >= LOGO_SIZE.min &&
    v.logoSize <= LOGO_SIZE.max &&
    typeof v.caption === 'string' &&
    (v.captionPosition === 'below' || v.captionPosition === 'above') &&
    ECC_LEVELS.includes(v.ecc as ErrorCorrection) &&
    typeof v.margin === 'number' &&
    v.margin >= MARGIN.min &&
    v.margin <= MARGIN.max
  );
}
