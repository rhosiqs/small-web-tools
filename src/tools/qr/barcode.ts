/** 1D barcodes via bwip-js (loaded only when the Barcode tab opens), with friendly checks first. */

export const BARCODE_FORMATS = ['code128', 'ean13', 'ean8', 'upca', 'code39', 'itf'] as const;
export type BarcodeFormat = (typeof BARCODE_FORMATS)[number];

const BWIP_ID: Record<BarcodeFormat, string> = {
  code128: 'code128',
  ean13: 'ean13',
  ean8: 'ean8',
  upca: 'upca',
  code39: 'code39',
  itf: 'interleaved2of5',
};

export interface BarcodeStyle {
  format: BarcodeFormat;
  showText: boolean;
  colour: string;
  barWidth: number;
  height: number;
  margin: number;
}

/** A valid example per format, shown greyed until a value is typed. */
export const BARCODE_SAMPLES: Record<BarcodeFormat, string> = {
  code128: 'SWT-2026-0001',
  ean13: '4006381333931',
  ean8: '96385074',
  upca: '036000291452',
  code39: 'ABC-123',
  itf: '12345678',
};

export const DEFAULT_BARCODE: BarcodeStyle = {
  format: 'code128',
  showText: true,
  colour: '#1C1B18',
  barWidth: 2,
  height: 80,
  margin: 10,
};

export const BAR_WIDTH = { min: 1, max: 4 } as const;
export const BAR_HEIGHT = { min: 40, max: 160 } as const;
export const BAR_MARGIN = { min: 0, max: 40 } as const;

export type BarcodeProblem =
  | 'empty'
  | 'ascii'
  | 'digits'
  | 'length-ean13'
  | 'length-ean8'
  | 'length-upca'
  | 'checksum'
  | 'code39'
  | 'even';

/** GS1 mod-10 check digit for EAN/UPC bodies. */
export function gs1CheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const digit = Number(body[body.length - 1 - i]);
    sum += i % 2 === 0 ? digit * 3 : digit;
  }
  return (10 - (sum % 10)) % 10;
}

const GS1_LENGTH: Partial<Record<BarcodeFormat, number>> = { ean13: 13, ean8: 8, upca: 12 };

/** Normalise and check a value; EAN/UPC accept the number with or without its check digit. */
export function checkBarcode(
  format: BarcodeFormat,
  raw: string,
): { value: string } | { problem: BarcodeProblem } {
  const value = format === 'code39' ? raw.trim().toUpperCase() : raw.trim();
  if (!value) return { problem: 'empty' };
  const full = GS1_LENGTH[format];
  if (full) {
    if (!/^\d+$/.test(value)) return { problem: 'digits' };
    if (value.length === full - 1) return { value: value + gs1CheckDigit(value) };
    if (value.length !== full) return { problem: `length-${format}` as BarcodeProblem };
    return gs1CheckDigit(value.slice(0, -1)) === Number(value.at(-1)) ? { value } : { problem: 'checksum' };
  }
  if (format === 'itf') {
    if (!/^\d+$/.test(value)) return { problem: 'digits' };
    return value.length % 2 === 0 ? { value } : { problem: 'even' };
  }
  if (format === 'code39') {
    return /^[A-Z\d .$/+%-]+$/.test(value) ? { value } : { problem: 'code39' };
  }
  return /^[\x20-\x7E]+$/.test(value) ? { value } : { problem: 'ascii' };
}

/** bwip-js measures height in millimetres at 72 dpi. */
const MM_PER_PX = 25.4 / 72;

export async function barcodeSvg(
  value: string,
  style: BarcodeStyle,
  background: string | null,
): Promise<string> {
  const bwip = await import('bwip-js/browser');
  const svg = bwip.toSVG({
    bcid: BWIP_ID[style.format],
    text: value,
    scaleX: style.barWidth,
    scaleY: 1,
    height: style.height * MM_PER_PX,
    includetext: style.showText,
    textxalign: 'center',
    textsize: 11,
    textyoffset: 3,
    barcolor: style.colour.slice(1),
    textcolor: style.colour.slice(1),
    ...(background ? { backgroundcolor: background.slice(1) } : {}),
    paddingwidth: style.margin / style.barWidth,
    paddingheight: style.margin / 2,
  });
  // Give the drawing an intrinsic size so it rasterises at its natural proportions.
  const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  return box ? svg.replace('<svg ', `<svg width="${box[1]}" height="${box[2]}" `) : svg;
}

export function isBarcodeStyle(value: unknown): value is BarcodeStyle {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    BARCODE_FORMATS.includes(v.format as BarcodeFormat) &&
    typeof v.showText === 'boolean' &&
    typeof v.colour === 'string' &&
    /^#[\da-f]{6}$/i.test(v.colour) &&
    typeof v.barWidth === 'number' &&
    v.barWidth >= BAR_WIDTH.min &&
    v.barWidth <= BAR_WIDTH.max &&
    typeof v.height === 'number' &&
    v.height >= BAR_HEIGHT.min &&
    v.height <= BAR_HEIGHT.max &&
    typeof v.margin === 'number' &&
    v.margin >= BAR_MARGIN.min &&
    v.margin <= BAR_MARGIN.max
  );
}
