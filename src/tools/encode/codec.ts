// Pure encode/decode functions. Every function works on Unicode text through UTF-8 bytes.

export type Codec = 'base64' | 'url' | 'unicode' | 'hex';
export type Direction = 'encode' | 'decode';

export interface CodecOptions {
  /** Base64: use - and _ and drop padding. */
  urlSafe?: boolean;
  /** URL: keep reserved characters (/ ? & = # :) as they are. */
  keepReserved?: boolean;
  /** Unicode: escape every character, not only non-ASCII. */
  escapeAll?: boolean;
  /** Unicode: \u escapes or U+ code points. */
  unicodeStyle?: 'escape' | 'codepoint';
  /** Hex: bytes in hex or decimal. */
  byteBase?: 16 | 10;
  /** Hex: separate bytes with spaces. */
  spaced?: boolean;
}

export class DecodeError extends Error {}

const encoder = new TextEncoder();
const strictDecoder = new TextDecoder('utf-8', { fatal: true });

export function utf8Bytes(text: string): Uint8Array {
  return encoder.encode(text);
}

function bytesToText(bytes: Uint8Array): string {
  try {
    return strictDecoder.decode(bytes);
  } catch {
    throw new DecodeError('not-utf8');
  }
}

function base64Encode(text: string, urlSafe: boolean): string {
  let binary = '';
  for (const byte of utf8Bytes(text)) binary += String.fromCharCode(byte);
  const out = btoa(binary);
  return urlSafe ? out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : out;
}

function base64Decode(input: string): string {
  let clean = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) throw new DecodeError('bad-chars');
  clean = clean.replace(/=+$/, '');
  if (clean.length % 4 === 1) throw new DecodeError('bad-length');
  clean += '='.repeat((4 - (clean.length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(clean);
  } catch {
    throw new DecodeError('bad-chars');
  }
  return bytesToText(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

// '+' is left out on purpose: decoding reads a literal '+' as a space (form encoding).
const RESERVED = new Set([';', ',', '/', '?', ':', '@', '&', '=', '$', '#']);

function urlEncode(text: string, keepReserved: boolean): string {
  if (!keepReserved) return encodeURIComponent(text);
  return Array.from(text, (char) => (RESERVED.has(char) ? char : encodeURIComponent(char))).join('');
}

function urlDecode(input: string): string {
  try {
    return decodeURIComponent(input.replace(/\+/g, ' '));
  } catch {
    throw new DecodeError('bad-percent');
  }
}

function unicodeEncode(text: string, escapeAll: boolean, style: 'escape' | 'codepoint'): string {
  if (style === 'codepoint') {
    return Array.from(
      text,
      (char) => `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`,
    ).join(' ');
  }
  return Array.from(text, (char) => {
    const code = char.codePointAt(0)!;
    if (code < 128 && !escapeAll) return char;
    return code > 0xffff
      ? `\\u{${code.toString(16).toUpperCase()}}`
      : `\\u${code.toString(16).toUpperCase().padStart(4, '0')}`;
  }).join('');
}

function unicodeDecode(input: string): string {
  const fromCode = (hex: string) => {
    const code = Number.parseInt(hex, 16);
    if (!Number.isFinite(code) || code > 0x10ffff) throw new DecodeError('bad-codepoint');
    return String.fromCodePoint(code);
  };
  // U+XXXX lists (separated by spaces or commas) decode to their characters.
  if (/^\s*(U\+[0-9a-fA-F]{1,6}[\s,]*)+$/i.test(input)) {
    return Array.from(input.matchAll(/U\+([0-9a-fA-F]{1,6})/gi), (match) => fromCode(match[1]!)).join('');
  }
  // Two \uXXXX escapes forming a surrogate pair become one character, because String.fromCodePoint
  // of each half yields the two UTF-16 units of that character.
  return input.replace(/\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})/g, (_, a, b, c) =>
    fromCode(a ?? b ?? c),
  );
}

function hexEncode(text: string, base: 16 | 10, spaced: boolean): string {
  const parts = Array.from(utf8Bytes(text), (byte) =>
    base === 16 ? byte.toString(16).toUpperCase().padStart(2, '0') : String(byte),
  );
  return parts.join(spaced || base === 10 ? ' ' : '');
}

function hexDecode(input: string, base: 16 | 10): string {
  if (base === 10) {
    const tokens = input.split(/[\s,;]+/).filter(Boolean);
    const bytes = tokens.map((token) => {
      if (!/^\d{1,3}$/.test(token)) throw new DecodeError('bad-chars');
      const value = Number(token);
      if (value > 255) throw new DecodeError('bad-byte');
      return value;
    });
    return bytesToText(Uint8Array.from(bytes));
  }
  const clean = input.replace(/0x/gi, '').replace(/[\s,:;-]+/g, '');
  if (!/^[0-9a-fA-F]*$/.test(clean)) throw new DecodeError('bad-chars');
  if (clean.length % 2) throw new DecodeError('odd-length');
  return bytesToText(Uint8Array.from(clean.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16)));
}

export function convert(
  codec: Codec,
  direction: Direction,
  input: string,
  options: CodecOptions = {},
): string {
  if (!input) return '';
  if (direction === 'encode') {
    switch (codec) {
      case 'base64':
        return base64Encode(input, !!options.urlSafe);
      case 'url':
        return urlEncode(input, !!options.keepReserved);
      case 'unicode':
        return unicodeEncode(input, !!options.escapeAll, options.unicodeStyle ?? 'escape');
      case 'hex':
        return hexEncode(input, options.byteBase ?? 16, options.spaced ?? true);
    }
  }
  switch (codec) {
    case 'base64':
      return base64Decode(input);
    case 'url':
      return urlDecode(input);
    case 'unicode':
      return unicodeDecode(input);
    case 'hex':
      return hexDecode(input, options.byteBase ?? 16);
  }
}

export function countText(text: string): { chars: number; bytes: number } {
  return { chars: Array.from(text).length, bytes: utf8Bytes(text).length };
}
