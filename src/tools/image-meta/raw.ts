/**
 * Camera RAW files: find the TIFF metadata blocks and the embedded preview JPEG so that ExifReader
 * and the browser can use them. TIFF-based RAWs (CR2, NEF, ARW, DNG, PEF, SRW) only need the
 * preview; CR3 keeps its EXIF in Canon boxes, RAF inside an embedded JPEG, and ORF/RW2 behind a
 * non-standard TIFF magic number.
 */

export type RawKind = 'cr3' | 'raf' | 'tiff' | 'orf' | 'rw2';

/** A block for ExifReader: a full TIFF, or a JPEG that carries its own EXIF. */
export interface MetaBlock {
  bytes: Uint8Array;
  kind: 'tiff' | 'jpeg';
}

export interface RawParts {
  kind: RawKind;
  blocks: MetaBlock[];
  preview: Uint8Array | null;
  /** CR3 only: the Canon maker note, stored as its own TIFF (CMT3). */
  canonNote?: Uint8Array;
}

const CANON_UUID = '85c0b687820f11e08111f4ce462b6a48';
const PREVIEW_UUID = 'eaf42b5e1c984b88b9fbb7dc406e4d16';
const EXIF_POINTER = 0x8769;
const GPS_POINTER = 0x8825;

const ascii = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.subarray(at, at + length));

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export function rawKind(bytes: Uint8Array): RawKind | null {
  if (bytes.length < 16) return null;
  if (ascii(bytes, 4, 8) === 'ftypcrx ') return 'cr3';
  if (ascii(bytes, 0, 15) === 'FUJIFILMCCD-RAW') return 'raf';
  const magic = ascii(bytes, 0, 4);
  if (magic === 'IIRO' || magic === 'IIRS' || magic === 'MMOR') return 'orf';
  if (magic === 'IIU\0') return 'rw2';
  if (magic === 'II*\0' || magic === 'MM\0*') return 'tiff';
  return null;
}

interface Box {
  type: string;
  start: number;
  /** Where the payload starts, after the size and type (and a 16-byte uuid for uuid boxes). */
  body: number;
  end: number;
  uuid?: string;
}

/** Child boxes of an ISO base media range. Large mdat boxes are skipped, not read. */
function boxes(bytes: Uint8Array, start: number, end: number): Box[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const found: Box[] = [];
  let at = start;
  while (at + 8 <= end) {
    let size = view.getUint32(at);
    const type = ascii(bytes, at + 4, 4);
    let body = at + 8;
    if (size === 1) {
      if (at + 16 > end) break;
      size = Number(view.getBigUint64(at + 8));
      body = at + 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < 8 || at + size > end) break;
    const box: Box = { type, start: at, body, end: at + size };
    if (type === 'uuid' && body + 16 <= box.end) {
      box.uuid = hex(bytes.subarray(body, body + 16));
      box.body = body + 16;
    }
    found.push(box);
    at += size;
  }
  return found;
}

/** The first JPEG (FF D8 FF) inside a range, up to the range end. */
function jpegIn(bytes: Uint8Array, start: number, end: number): Uint8Array | null {
  for (let at = start; at + 3 <= end && at < start + 64; at += 1) {
    if (bytes[at] === 0xff && bytes[at + 1] === 0xd8 && bytes[at + 2] === 0xff) {
      return bytes.subarray(at, end);
    }
  }
  return null;
}

/**
 * Canon CMT2 and CMT4 are TIFFs whose first IFD is really the Exif or GPS IFD. Append a one-entry
 * IFD0 that points at it, so readers name the tags correctly. Offsets stay valid: the base is unchanged.
 */
export function rehome(tiff: Uint8Array, pointer: number): Uint8Array {
  const little = tiff[0] === 0x49;
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const original = view.getUint32(4, little);
  const at = tiff.length + (tiff.length % 2);
  const out = new Uint8Array(at + 18);
  out.set(tiff);
  const write = new DataView(out.buffer);
  write.setUint32(4, at, little);
  write.setUint16(at, 1, little);
  write.setUint16(at + 2, pointer, little);
  write.setUint16(at + 4, 4, little);
  write.setUint32(at + 6, 1, little);
  write.setUint32(at + 10, original, little);
  write.setUint32(at + 14, 0, little);
  return out;
}

function cr3(bytes: Uint8Array): RawParts {
  const blocks: MetaBlock[] = [];
  let preview: Uint8Array | null = null;
  let thumbnail: Uint8Array | null = null;
  let canonNote: Uint8Array | undefined;
  for (const top of boxes(bytes, 0, bytes.length)) {
    if (top.type === 'moov') {
      for (const inner of boxes(bytes, top.body, top.end)) {
        if (inner.uuid !== CANON_UUID) continue;
        for (const item of boxes(bytes, inner.body, inner.end)) {
          const data = bytes.subarray(item.body, item.end);
          if (item.type === 'CMT1') blocks.push({ bytes: data, kind: 'tiff' });
          if (item.type === 'CMT2') blocks.push({ bytes: rehome(data, EXIF_POINTER), kind: 'tiff' });
          if (item.type === 'CMT3') canonNote = data;
          if (item.type === 'CMT4') blocks.push({ bytes: rehome(data, GPS_POINTER), kind: 'tiff' });
          if (item.type === 'THMB') thumbnail = jpegIn(bytes, item.body, item.end);
        }
      }
    }
    if (top.uuid === PREVIEW_UUID) {
      for (const item of boxes(bytes, top.body + 8, top.end)) {
        if (item.type === 'PRVW') preview = jpegIn(bytes, item.body, item.end);
      }
    }
  }
  return { kind: 'cr3', blocks, preview: preview ?? thumbnail, canonNote };
}

function raf(bytes: Uint8Array): RawParts {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 92) return { kind: 'raf', blocks: [], preview: null };
  const offset = view.getUint32(84);
  const length = view.getUint32(88);
  const embedded = offset + length <= bytes.length ? jpegIn(bytes, offset, offset + length) : null;
  return {
    kind: 'raf',
    blocks: embedded ? [{ bytes: embedded, kind: 'jpeg' }] : [],
    preview: embedded,
  };
}

/** The largest JPEG referenced from a TIFF's IFD chain and SubIFDs (previews, JpgFromRaw). */
export function tiffPreview(bytes: Uint8Array): Uint8Array | null {
  const little = bytes[0] === 0x49;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);
  const seen = new Set<number>();
  const queue = [u32(4)];
  let best: Uint8Array | null = null;
  const consider = (offset: number, length: number) => {
    if (!offset || !length || offset + length > bytes.length) return;
    if (bytes[offset] !== 0xff || bytes[offset + 1] !== 0xd8) return;
    if (!best || length > best.length) best = bytes.subarray(offset, offset + length);
  };
  while (queue.length && seen.size < 32) {
    const at = queue.shift() as number;
    if (!at || seen.has(at) || at + 2 > bytes.length) continue;
    seen.add(at);
    const count = u16(at);
    if (at + 2 + count * 12 + 4 > bytes.length) continue;
    const tags = new Map<number, { type: number; count: number; field: number }>();
    for (let i = 0; i < count; i += 1) {
      const entry = at + 2 + i * 12;
      tags.set(u16(entry), { type: u16(entry + 2), count: u32(entry + 4), field: entry + 8 });
    }
    const value = (tag: number) => {
      const entry = tags.get(tag);
      if (!entry) return 0;
      return entry.type === 3 ? u16(entry.field) : u32(entry.field);
    };
    consider(value(0x0201), value(0x0202));
    // Old-style JPEG previews (compression 6) stored as a single strip.
    if (value(0x0103) === 6 && tags.get(0x0111)?.count === 1) consider(value(0x0111), value(0x0117));
    const sub = tags.get(0x014a);
    if (sub?.count === 1) queue.push(u32(sub.field));
    else if (sub) {
      const list = u32(sub.field);
      for (let i = 0; i < Math.min(sub.count, 8); i += 1) {
        if (list + i * 4 + 4 <= bytes.length) queue.push(u32(list + i * 4));
      }
    }
    queue.push(u32(at + 2 + count * 12));
  }
  return best;
}

/** A copy of an ORF or RW2 header with the standard TIFF magic, so ExifReader accepts it. */
function standardMagic(bytes: Uint8Array): Uint8Array {
  const copy = bytes.slice();
  if (copy[0] === 0x49) {
    copy[2] = 0x2a;
    copy[3] = 0x00;
  } else {
    copy[2] = 0x00;
    copy[3] = 0x2a;
  }
  return copy;
}

export function rawParts(bytes: Uint8Array): RawParts | null {
  const kind = rawKind(bytes);
  if (!kind) return null;
  try {
    if (kind === 'cr3') return cr3(bytes);
    if (kind === 'raf') return raf(bytes);
    const tiff = kind === 'tiff' ? bytes : standardMagic(bytes);
    return {
      kind,
      blocks: kind === 'tiff' ? [] : [{ bytes: tiff, kind: 'tiff' }],
      preview: tiffPreview(tiff),
    };
  } catch {
    return { kind, blocks: [], preview: null };
  }
}
