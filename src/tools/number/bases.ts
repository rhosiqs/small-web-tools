export const BASES = ['bin', 'oct', 'dec', 'hex', 'b60', 'roman'] as const;
export type Base = (typeof BASES)[number];

export class ParseError extends Error {}

const ROMAN: [number, string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function toRoman(value: bigint): string | null {
  if (value < 1n || value > 3999n) return null;
  let rest = Number(value);
  let out = '';
  for (const [amount, symbol] of ROMAN) {
    while (rest >= amount) {
      out += symbol;
      rest -= amount;
    }
  }
  return out;
}

export function fromRoman(input: string): bigint {
  const text = input.trim().toUpperCase();
  if (!text || !/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(text))
    throw new ParseError('roman');
  let index = 0;
  let total = 0;
  for (const [amount, symbol] of ROMAN) {
    while (text.startsWith(symbol, index)) {
      total += amount;
      index += symbol.length;
    }
  }
  return BigInt(total);
}

const DIGITS: Record<'bin' | 'oct' | 'dec' | 'hex', { re: RegExp; prefix: string; strip: RegExp }> = {
  bin: { re: /^[01]+$/, prefix: '0b', strip: /^0b/i },
  oct: { re: /^[0-7]+$/, prefix: '0o', strip: /^0o/i },
  dec: { re: /^\d+$/, prefix: '', strip: /^$/ },
  hex: { re: /^[0-9a-f]+$/i, prefix: '0x', strip: /^0x|^#/i },
};

/** Reads a whole number written in `base`. Spaces, commas and underscores are ignored; a leading minus is allowed. */
export function parseNumber(base: Base, input: string): bigint {
  if (base === 'roman') return fromRoman(input);
  const trimmed = input.trim();
  if (!trimmed) throw new ParseError('empty');
  if (base === 'b60') {
    const negative = trimmed.startsWith('-');
    const parts = trimmed
      .replace(/^-/, '')
      .split(/[:;,\s]+/)
      .filter(Boolean);
    if (!parts.length || parts.some((part) => !/^\d{1,2}$/.test(part) || Number(part) > 59))
      throw new ParseError('b60');
    const value = parts.reduce((sum, part) => sum * 60n + BigInt(part), 0n);
    return negative ? -value : value;
  }
  const negative = trimmed.startsWith('-');
  const spec = DIGITS[base];
  const clean = trimmed
    .replace(/^-/, '')
    .replace(/[\s_,]/g, '')
    .replace(spec.strip, '');
  if (!spec.re.test(clean)) throw new ParseError(base);
  const value = BigInt(spec.prefix + clean);
  return negative ? -value : value;
}

const groupFromRight = (text: string, size: number, separator: string) =>
  text.replace(new RegExp(`\\B(?=(.{${size}})+(?!.))`, 'g'), separator);

/** Writes a number in `base` for display (grouped). Roman returns null outside 1–3,999. */
export function formatNumber(base: Base, value: bigint, locale = 'en'): string | null {
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;
  switch (base) {
    case 'bin': {
      const raw = abs.toString(2);
      return sign + groupFromRight(raw.padStart(Math.ceil(raw.length / 4) * 4, '0'), 4, ' ');
    }
    case 'oct':
      return sign + abs.toString(8);
    case 'dec':
      return sign + abs.toLocaleString(locale);
    case 'hex':
      return sign + groupFromRight(abs.toString(16).toUpperCase(), 4, ' ');
    case 'b60': {
      const parts: string[] = [];
      let rest = abs;
      do {
        parts.unshift(String(rest % 60n).padStart(2, '0'));
        rest /= 60n;
      } while (rest > 0n);
      return sign + parts.join(':');
    }
    case 'roman':
      return value < 0n ? null : toRoman(value);
  }
}

/** The value as it would be typed back into the input for `base` (no grouping). */
export function plainNumber(base: Base, value: bigint): string {
  const formatted = formatNumber(base, value);
  if (formatted == null) return '';
  return base === 'b60' || base === 'roman' ? formatted : formatted.replace(/[\s,]/g, '');
}
