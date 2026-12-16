/**
 * PDF metadata: the document information dictionary and the XMP packet.
 *
 * Cleaning edits bytes in place and never changes the file length: a PDF's cross-reference
 * table stores byte offsets, so values are blanked with spaces rather than cut out.
 */
import { type DocRow, PATH_LIKE, stamp } from './types';

const INFO_GROUP: Record<string, DocRow['group']> = {
  Title: 'core',
  Author: 'core',
  Subject: 'core',
  Keywords: 'core',
  CreationDate: 'core',
  ModDate: 'core',
  Creator: 'app',
  Producer: 'app',
};
/** Info keys mapped onto the shared names used for Office files. */
const INFO_NAME: Record<string, string> = {
  Title: 'title',
  Author: 'creator',
  Subject: 'subject',
  Keywords: 'keywords',
  CreationDate: 'created',
  ModDate: 'modified',
  Creator: 'Application',
  Producer: 'Producer',
};
const PRIVATE_KEYS = new Set(['Author']);
const XMP_PRIVATE = ['dc:creator', 'pdf:Author', 'photoshop:AuthorsPosition', 'xmp:Author'];
const XMP_FIELDS: [string, string, DocRow['group']][] = [
  ['dc:title', 'title', 'core'],
  ['dc:creator', 'creator', 'core'],
  ['dc:description', 'subject', 'core'],
  ['pdf:Keywords', 'keywords', 'core'],
  ['xmp:CreateDate', 'created', 'core'],
  ['xmp:ModifyDate', 'modified', 'core'],
  ['xmp:CreatorTool', 'Application', 'app'],
  ['pdf:Producer', 'Producer', 'app'],
  ['xmpMM:DocumentID', 'DocumentID', 'custom'],
  ['xmpMM:InstanceID', 'InstanceID', 'custom'],
];

const EMPTY_XMP =
  '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></x:xmpmeta>';

export const isPdf = (bytes: Uint8Array) =>
  bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;

/** One byte per char, so string indexes are byte offsets. */
function latin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return out;
}

interface Value {
  start: number;
  end: number;
  text: string | null;
}

/** End index (exclusive) of a literal string starting at `start` (the "("). */
function literalEnd(src: string, start: number): number {
  let depth = 0;
  for (let i = start; i < src.length; i += 1) {
    const char = src[i];
    if (char === '\\') i += 1;
    else if (char === '(') depth += 1;
    else if (char === ')') {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return src.length;
}

function decodeLiteral(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const char = raw[i] ?? '';
    if (char !== '\\') {
      out += char;
      continue;
    }
    const next = raw[i + 1] ?? '';
    i += 1;
    const escapes: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
    if (next in escapes) out += escapes[next];
    else if (/[0-7]/.test(next)) {
      const octal = /^[0-7]{1,3}/.exec(raw.slice(i))?.[0] ?? next;
      out += String.fromCharCode(Number.parseInt(octal, 8));
      i += octal.length - 1;
    } else if (next === '\r' || next === '\n') {
      if (next === '\r' && raw[i + 1] === '\n') i += 1;
    } else out += next;
  }
  return out;
}

/** PDF text string bytes (UTF-16BE with BOM, UTF-8 with BOM, or PDFDocEncoding ≈ Latin-1). */
function textString(bytes: string): string {
  const codes = Uint8Array.from(bytes, (char) => char.charCodeAt(0) & 0xff);
  if (codes[0] === 0xfe && codes[1] === 0xff) return new TextDecoder('utf-16be').decode(codes.subarray(2));
  if (codes[0] === 0xef && codes[1] === 0xbb && codes[2] === 0xbf)
    return new TextDecoder().decode(codes.subarray(3));
  return bytes;
}

/** Parses the value that starts at `i` (after whitespace) inside a dictionary. */
function readValue(src: string, from: number): Value {
  let i = from;
  while (/\s/.test(src[i] ?? '')) i += 1;
  const char = src[i];
  if (char === '(') {
    const end = literalEnd(src, i);
    return { start: i, end, text: textString(decodeLiteral(src.slice(i + 1, end - 1))) };
  }
  if (char === '<' && src[i + 1] !== '<') {
    const end = src.indexOf('>', i) + 1 || src.length;
    const hex = src.slice(i + 1, end - 1).replace(/\s/g, '');
    const padded = hex.length % 2 ? `${hex}0` : hex;
    const bytes = padded.replace(/../g, (pair) => String.fromCharCode(Number.parseInt(pair, 16)));
    return { start: i, end, text: textString(bytes) };
  }
  if (char === '<' || char === '[') {
    // Nested dictionary or array: skip it, it is not a text value.
    const open = char === '<' ? '<<' : '[';
    const close = char === '<' ? '>>' : ']';
    let depth = 0;
    let j = i;
    while (j < src.length) {
      if (src[j] === '(') {
        j = literalEnd(src, j);
        continue;
      }
      if (src.startsWith(open, j)) {
        depth += 1;
        j += open.length;
      } else if (src.startsWith(close, j)) {
        depth -= 1;
        j += close.length;
        if (depth === 0) break;
      } else j += 1;
    }
    return { start: i, end: j, text: null };
  }
  const token = /^\/?[^\s/<>[\]()]+(?:\s+\d+\s+R)?/.exec(src.slice(i))?.[0] ?? '';
  if (!token || /R$/.test(token)) return { start: i, end: i + token.length, text: null };
  return { start: i, end: i + token.length, text: token.startsWith('/') ? token.slice(1) : token };
}

interface InfoEntry {
  key: string;
  value: Value;
}

/** Entries of the dictionary that starts at `open` ("<<"); returns entries and the end index. */
function readDictionary(src: string, open: number): { entries: InfoEntry[]; end: number } {
  const entries: InfoEntry[] = [];
  let i = open + 2;
  while (i < src.length) {
    while (/\s/.test(src[i] ?? '')) i += 1;
    if (src.startsWith('>>', i)) return { entries, end: i + 2 };
    if (src[i] !== '/') {
      i += 1;
      continue;
    }
    const key = /^\/([^\s/<>[\]()]+)/.exec(src.slice(i, i + 128))?.[1] ?? '';
    i += key.length + 1;
    const value = readValue(src, i);
    entries.push({ key, value });
    i = Math.max(value.end, i + 1);
  }
  return { entries, end: src.length };
}

interface InfoDictionary {
  entries: InfoEntry[];
}

function findInfo(src: string): { dictionaries: InfoDictionary[]; hidden: boolean } {
  const refs = new Set<string>();
  for (const match of src.matchAll(/\/Info\s+(\d+)\s+(\d+)\s+R/g)) refs.add(`${match[1]} ${match[2]}`);
  const dictionaries: InfoDictionary[] = [];
  let hidden = false;
  for (const ref of refs) {
    const [num, gen] = ref.split(' ');
    const pattern = new RegExp(`(?:^|[^\\d])${num}\\s+${gen}\\s+obj\\s*<<`, 'g');
    let found = false;
    for (const match of src.matchAll(pattern)) {
      found = true;
      const open = (match.index ?? 0) + match[0].length - 2;
      dictionaries.push(readDictionary(src, open));
    }
    if (!found) hidden = true;
  }
  return { dictionaries, hidden };
}

function pdfDate(value: string): string {
  const match = /^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Zz+-])?(\d{2})?'?(\d{2})?/.exec(value);
  if (!match) return value;
  const [, y, mo = '01', d = '01', h = '00', mi = '00', s = '00', sign, oh = '00', om = '00'] = match;
  const zone = !sign || sign.toUpperCase() === 'Z' ? 'Z' : `${sign}${oh}:${om}`;
  return stamp(`${y}-${mo}-${d}T${h}:${mi}:${s}${zone}`);
}

interface XmpPacket {
  start: number;
  end: number;
  xml: string;
}

function findXmp(src: string): XmpPacket[] {
  const packets: XmpPacket[] = [];
  for (const match of src.matchAll(/<x:xmpmeta[\s>][\s\S]*?<\/x:xmpmeta>/g)) {
    const start = match.index ?? 0;
    const raw = match[0];
    const xml = new TextDecoder().decode(Uint8Array.from(raw, (char) => char.charCodeAt(0) & 0xff));
    packets.push({ start, end: start + raw.length, xml });
  }
  return packets;
}

function xmpValue(doc: Document, qualified: string): string {
  const [prefix, local] = qualified.split(':');
  const nodes = Array.from(doc.getElementsByTagName('*')).filter(
    (el) => el.localName === local && el.prefix === prefix,
  );
  const attrs = Array.from(doc.getElementsByTagName('*'))
    .map((el) => el.getAttribute(qualified))
    .filter((value): value is string => Boolean(value));
  const node = nodes[0];
  if (node) {
    const items = Array.from(node.getElementsByTagName('*')).filter((el) => el.localName === 'li');
    const parts = items.length
      ? items.map((el) => el.textContent?.trim() ?? '')
      : [node.textContent?.trim() ?? ''];
    return parts.filter(Boolean).join('; ');
  }
  return attrs[0] ?? '';
}

/** True when the file has a metadata stream we can't read as plain text (compressed). */
function hasCompressedXmp(src: string): boolean {
  return /\/Type\s*\/Metadata[^>]*\/Filter|\/Filter[^>]*\/Type\s*\/Metadata/.test(src);
}

export function readPdf(bytes: Uint8Array) {
  const src = latin1(bytes);
  const rows: DocRow[] = [];
  const seen = new Set<string>();
  const add = (row: DocRow) => {
    if (seen.has(row.name) || !row.value) return;
    seen.add(row.name);
    rows.push(row);
  };
  const version = /^%PDF-(\d\.\d)/.exec(src)?.[1];
  const info = findInfo(src);
  // The newest revision is usually last in the file.
  for (const dictionary of [...info.dictionaries].reverse()) {
    for (const { key, value } of dictionary.entries) {
      if (value.text === null) continue;
      const name = INFO_NAME[key] ?? key;
      const text = key.endsWith('Date') ? pdfDate(value.text) : value.text.trim();
      add({
        id: `info/${key}`,
        group: INFO_GROUP[key] ?? 'custom',
        name,
        value: text,
        private: PRIVATE_KEYS.has(key) || (key in INFO_GROUP ? false : PATH_LIKE.test(text)),
      });
    }
  }
  for (const packet of findXmp(src)) {
    const doc = new DOMParser().parseFromString(packet.xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) continue;
    for (const [field, name, group] of XMP_FIELDS) {
      const raw = xmpValue(doc, field);
      const value = /Date$/.test(field) ? stamp(raw) : raw;
      add({ id: `xmp/${field}`, group, name, value, private: XMP_PRIVATE.includes(field) });
    }
  }
  if (version) add({ id: 'pdf/version', group: 'app', name: 'PdfVersion', value: version, private: false });
  const pageObjects = src.match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? 0;
  const counts = Array.from(
    src.matchAll(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages/g),
  ).map((match) => Number(match[1] ?? match[2]));
  const pages = pageObjects || (counts.length ? Math.max(...counts) : 0);
  const encrypted = /\/Encrypt\s+(\d+\s+\d+\s+R|<<)/.test(src);
  const locked = encrypted ? 'encrypted' : info.hidden || hasCompressedXmp(src) ? 'compressed' : null;
  return { rows, pages: pages || null, locked: locked as 'encrypted' | 'compressed' | null };
}

/** Blanks private (or all) metadata in place; returns null when the file can't be cleaned safely. */
export function stripPdf(input: Uint8Array, mode: 'private' | 'all'): Uint8Array | null {
  const src = latin1(input);
  const { locked } = readPdf(input);
  if (locked) return null;
  const out = input.slice();
  const blank = (start: number, end: number, keep = '') => {
    for (let i = start; i < end; i += 1) out[i] = 0x20;
    for (let i = 0; i < keep.length; i += 1) out[start + i] = keep.charCodeAt(i);
  };
  for (const dictionary of findInfo(src).dictionaries) {
    for (const { key, value } of dictionary.entries) {
      if (value.text === null) continue;
      const drop =
        mode === 'all' || PRIVATE_KEYS.has(key) || (!(key in INFO_GROUP) && PATH_LIKE.test(value.text));
      if (drop) blank(value.start, value.end, '()');
    }
  }
  for (const packet of findXmp(src)) {
    if (mode === 'all') {
      // Leave an empty but well-formed packet: strict readers reject a bare xpacket.
      const empty = packet.end - packet.start >= EMPTY_XMP.length ? EMPTY_XMP : '';
      blank(packet.start, packet.end, empty);
      continue;
    }
    const raw = src.slice(packet.start, packet.end);
    for (const field of XMP_PRIVATE) {
      const escaped = field.replace(':', '\\:');
      const element = new RegExp(`<${escaped}(?:\\s[^>]*)?/>|<${escaped}[\\s>][\\s\\S]*?</${escaped}>`, 'g');
      const attribute = new RegExp(`\\s${escaped}\\s*=\\s*("[^"]*"|'[^']*')`, 'g');
      for (const match of [...raw.matchAll(element), ...raw.matchAll(attribute)]) {
        const at = packet.start + (match.index ?? 0);
        blank(at, at + match[0].length);
      }
    }
  }
  return out;
}
