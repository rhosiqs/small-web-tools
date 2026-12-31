/** Work out what a scanned code holds, so the result can offer the right action. */

type Kind = 'link' | 'wifi' | 'email' | 'phone' | 'sms' | 'contact' | 'place' | 'product' | 'text';

export interface Wifi {
  ssid: string;
  password: string;
  security: string;
  hidden: boolean;
}

export interface Classified {
  kind: Kind;
  /** The value shown in the list; Wi-Fi is laid out as label/value lines. */
  wifi?: Wifi;
  href?: string;
}

const PRODUCT_FORMATS = new Set(['EAN13', 'EAN8', 'UPCA', 'UPCE', 'EAN-13', 'EAN-8', 'UPC-A', 'UPC-E']);

/** Split on unescaped `;` and read `K:value` pairs, undoing backslash escapes. */
export function parseWifi(text: string): Wifi | null {
  if (!/^WIFI:/i.test(text)) return null;
  const fields: Record<string, string> = {};
  let key = '';
  let value = '';
  let inValue = false;
  for (let i = 5; i < text.length; i++) {
    const char = text[i]!;
    if (char === '\\' && i + 1 < text.length) {
      value += text[++i];
    } else if (!inValue && char === ':') {
      inValue = true;
    } else if (char === ';') {
      if (key) fields[key.toUpperCase()] = value;
      key = '';
      value = '';
      inValue = false;
    } else if (inValue) {
      value += char;
    } else {
      key += char;
    }
  }
  if (key) fields[key.toUpperCase()] = value;
  return {
    ssid: fields.S ?? '',
    password: fields.P ?? '',
    security: fields.T && fields.T !== 'nopass' ? fields.T : '',
    hidden: fields.H === 'true',
  };
}

export function classify(text: string, format: string): Classified {
  const trimmed = text.trim();
  if (PRODUCT_FORMATS.has(format)) return { kind: 'product' };
  if (/^https?:\/\/\S+$/i.test(trimmed)) return { kind: 'link', href: trimmed };
  const wifi = parseWifi(trimmed);
  if (wifi) return { kind: 'wifi', wifi };
  if (/^mailto:/i.test(trimmed)) return { kind: 'email', href: trimmed };
  const matmsg = /^MATMSG:TO:([^;]+);/i.exec(trimmed);
  if (matmsg) return { kind: 'email', href: `mailto:${matmsg[1]}` };
  if (/^tel:[+\d\s()-]+$/i.test(trimmed)) return { kind: 'phone', href: trimmed.replace(/[\s()-]/g, '') };
  if (/^(smsto|sms):/i.test(trimmed)) return { kind: 'sms' };
  if (/^BEGIN:VCARD/i.test(trimmed) || /^MECARD:/i.test(trimmed)) return { kind: 'contact' };
  if (/^geo:-?[\d.]+,-?[\d.]+/i.test(trimmed)) return { kind: 'place' };
  return { kind: 'text' };
}

/** Human names for zxing's format identifiers. */
export function formatName(format: string): string {
  const names: Record<string, string> = {
    QRCode: 'QR code',
    MicroQRCode: 'Micro QR',
    rMQRCode: 'rMQR',
    DataMatrix: 'Data Matrix',
    Aztec: 'Aztec',
    PDF417: 'PDF417',
    MaxiCode: 'MaxiCode',
    EAN13: 'EAN-13',
    EAN8: 'EAN-8',
    UPCA: 'UPC-A',
    UPCE: 'UPC-E',
    Code128: 'Code 128',
    Code39: 'Code 39',
    Code93: 'Code 93',
    Codabar: 'Codabar',
    ITF: 'ITF',
    DataBar: 'DataBar',
    DataBarExpanded: 'DataBar Expanded',
    DataBarLimited: 'DataBar Limited',
    DXFilmEdge: 'DX Film Edge',
  };
  return names[format] ?? format;
}

/** Group product numbers the way they are printed: 4 710088 412345. */
export function groupProduct(text: string): string {
  if (/^\d{13}$/.test(text)) return `${text[0]} ${text.slice(1, 7)} ${text.slice(7)}`;
  if (/^\d{12}$/.test(text)) return `${text[0]} ${text.slice(1, 6)} ${text.slice(6, 11)} ${text[11]}`;
  if (/^\d{8}$/.test(text)) return `${text.slice(0, 4)} ${text.slice(4)}`;
  return text;
}

/**
 * One CSV cell. A code can hold anything, and spreadsheets run a cell that starts like a formula, so
 * those get a leading apostrophe, which marks text. Plain numbers such as -5 or +886912345678 stay as they are.
 */
function csvCell(value: string): string {
  const formula = /^\s*[=+\-@＝＋－＠]/.test(value) && !/^[+-]?\d+(\.\d+)?$/.test(value);
  const text = formula ? `'${value}` : value;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(
  rows: { time: Date; format: string; kind: string; text: string; source: string }[],
): string {
  const header = ['time', 'format', 'kind', 'text', 'source'];
  const lines = rows.map((row) =>
    [row.time.toISOString(), row.format, row.kind, row.text, row.source].map(csvCell).join(','),
  );
  return `\uFEFF${[header.join(','), ...lines].join('\r\n')}\r\n`;
}
