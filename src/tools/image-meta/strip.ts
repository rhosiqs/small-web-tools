/**
 * Remove metadata from JPEG, PNG and WebP without re-encoding the picture.
 * EXIF is edited in place: removed entries are taken out of their IFD and their bytes zeroed,
 * so nothing private is left behind in the file. The thumbnail (IFD1) always goes: it can show
 * the uncropped original.
 */

export type StripMode = 'private' | 'all';
export type EditableFormat = 'jpeg' | 'png' | 'webp';

type IfdName = 'ifd0' | 'exif' | 'gps' | 'interop';
const POINTERS: Record<number, IfdName> = { 34665: 'exif', 34853: 'gps', 40965: 'interop' };

/** Tags that identify a person, a device or a moment. */
const PRIVATE_TAGS = new Set([
  0x010e, // ImageDescription (free text)
  0x0132, // DateTime
  0x013b, // Artist
  0x013c, // HostComputer
  0x8298, // Copyright can name a person; keep out of a shared copy
  0x9003, // DateTimeOriginal
  0x9004, // DateTimeDigitized
  0x9010, // OffsetTime
  0x9011, // OffsetTimeOriginal
  0x9012, // OffsetTimeDigitized
  0x927c, // MakerNote (often holds serial numbers)
  0x9286, // UserComment
  0x9290, // SubSecTime
  0x9291, // SubSecTimeOriginal
  0x9292, // SubSecTimeDigitized
  0x9c9b, // XPTitle
  0x9c9c, // XPComment
  0x9c9d, // XPAuthor
  0x9c9e, // XPKeywords
  0x9c9f, // XPSubject
  0xa420, // ImageUniqueID
  0xa430, // CameraOwnerName
  0xa431, // BodySerialNumber
  0xa435, // LensSerialNumber
  0xc62f, // CameraSerialNumber (DNG)
]);

/** What a picture needs to display the same way. */
const ESSENTIAL: Record<IfdName, Set<number>> = {
  ifd0: new Set([0x0112, 0x011a, 0x011b, 0x0128, 0x0213, 0x8769]),
  exif: new Set([0x9000, 0xa001, 0xa002, 0xa003]),
  gps: new Set(),
  interop: new Set(),
};

function keepTag(mode: StripMode, ifd: IfdName, tag: number): boolean {
  if (mode === 'all') return ESSENTIAL[ifd].has(tag);
  if (ifd === 'gps' || tag === 0x8825) return false;
  return !PRIVATE_TAGS.has(tag);
}

const TYPE_SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];

/** Edit a TIFF/EXIF block in place. `bytes` starts at the TIFF header ("II*\0" or "MM\0*"). */
export function editTiff(bytes: Uint8Array, mode: StripMode): void {
  if (bytes.length < 8) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const little = view.getUint16(0) === 0x4949;
  const u16 = (o: number) => view.getUint16(o, little);
  const u32 = (o: number) => view.getUint32(o, little);
  const inside = (o: number, n: number) => o >= 8 && n >= 0 && o + n <= bytes.length;
  const zero = (o: number, n: number) => {
    if (inside(o, n)) bytes.fill(0, o, o + n);
  };
  const visited = new Set<number>();

  const entryInfo = (e: number) => {
    const tag = u16(e);
    const type = u16(e + 2);
    const count = u32(e + 4);
    const size = (TYPE_SIZE[type] ?? 1) * count;
    return { tag, size, outOfLine: size > 4, value: u32(e + 8) };
  };

  /** Zero a whole IFD, its values and whatever it points at. */
  const dropIfd = (offset: number, thumbnail = false) => {
    if (!inside(offset, 2) || visited.has(offset)) return;
    visited.add(offset);
    const count = u16(offset);
    if (!inside(offset + 2, count * 12 + 4)) return;
    let thumbOffset = 0;
    let thumbLength = 0;
    for (let i = 0; i < count; i++) {
      const entry = entryInfo(offset + 2 + i * 12);
      if (POINTERS[entry.tag]) dropIfd(entry.value);
      if (entry.outOfLine) zero(entry.value, entry.size);
      if (thumbnail && (entry.tag === 0x0201 || entry.tag === 0x0111)) thumbOffset = entry.value;
      if (thumbnail && (entry.tag === 0x0202 || entry.tag === 0x0117)) thumbLength = entry.value;
    }
    if (thumbOffset && thumbLength) zero(thumbOffset, thumbLength);
    zero(offset, 2 + count * 12 + 4);
  };

  const walk = (offset: number, name: IfdName): number => {
    if (!inside(offset, 2) || visited.has(offset)) return 0;
    visited.add(offset);
    const count = u16(offset);
    const end = offset + 2 + count * 12;
    if (!inside(offset + 2, count * 12 + 4)) return 0;
    const kept: Uint8Array[] = [];
    for (let i = 0; i < count; i++) {
      const at = offset + 2 + i * 12;
      const entry = entryInfo(at);
      const pointer = POINTERS[entry.tag];
      if (keepTag(mode, name, entry.tag)) {
        if (pointer) walk(entry.value, pointer);
        kept.push(bytes.slice(at, at + 12));
      } else {
        if (pointer) dropIfd(entry.value);
        if (entry.outOfLine) zero(entry.value, entry.size);
      }
    }
    const next = u32(end);
    // Rewrite the entry list compactly, then the next-IFD pointer, then zero what is left.
    view.setUint16(offset, kept.length, little);
    for (const [i, entry] of kept.entries()) bytes.set(entry, offset + 2 + i * 12);
    const newEnd = offset + 2 + kept.length * 12;
    view.setUint32(newEnd, name === 'ifd0' ? 0 : next, little);
    bytes.fill(0, newEnd + 4, end + 4);
    return next;
  };

  const thumbnailIfd = walk(u32(4), 'ifd0');
  if (thumbnailIfd) dropIfd(thumbnailIfd, true);
}

const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0, 0];
const startsWith = (bytes: Uint8Array, prefix: number[] | string, at = 0) => {
  const list = typeof prefix === 'string' ? Array.from(prefix, (c) => c.charCodeAt(0)) : prefix;
  return list.every((value, i) => bytes[at + i] === value);
};

export function detectFormat(bytes: Uint8Array): EditableFormat | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(bytes, 'RIFF') && startsWith(bytes, 'WEBP', 8)) return 'webp';
  return null;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function stripJpeg(input: Uint8Array, mode: StripMode): Uint8Array {
  const parts: Uint8Array[] = [input.slice(0, 2)];
  let at = 2;
  while (at + 4 <= input.length) {
    if (input[at] !== 0xff) break;
    const marker = input[at + 1]!;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0xda) {
      // Start of scan: copy the picture up to its end marker, dropping anything appended after it
      // (multi-picture extras such as depth maps carry their own metadata).
      let end = input.length;
      for (let i = at + 2; i + 1 < input.length; i++) {
        if (input[i] === 0xff && input[i + 1] === 0xd9) {
          end = i + 2;
          break;
        }
      }
      parts.push(input.slice(at, end));
      return concat(parts);
    }
    const length = (input[at + 2]! << 8) | input[at + 3]!;
    const segment = input.slice(at, at + 2 + length);
    const body = 4;
    let keep = true;
    if (marker === 0xe1) {
      if (startsWith(segment, EXIF_HEADER, body)) editTiff(segment.subarray(body + 6), mode);
      else keep = false; // XMP and extended XMP
    } else if (marker === 0xe2) {
      keep = startsWith(segment, 'ICC_PROFILE', body);
    } else if (marker === 0xed || marker === 0xfe) {
      keep = false; // IPTC (Photoshop) and comments
    } else if (marker >= 0xe3 && marker <= 0xef && marker !== 0xee) {
      keep = false; // vendor APP segments; APP14 (Adobe) stays for colour decoding
    }
    if (keep) parts.push(segment);
    at += 2 + length;
  }
  parts.push(input.slice(at));
  return concat(parts);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function stripPng(input: Uint8Array, mode: StripMode): Uint8Array {
  const parts: Uint8Array[] = [input.slice(0, 8)];
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  let at = 8;
  while (at + 12 <= input.length) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...input.subarray(at + 4, at + 8));
    const chunk = input.slice(at, at + 12 + length);
    if (type === 'eXIf' && mode === 'private') {
      editTiff(chunk.subarray(8, 8 + length), mode);
      new DataView(chunk.buffer).setUint32(8 + length, crc32(chunk.subarray(4, 8 + length)));
      parts.push(chunk);
    } else if (!['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].includes(type)) {
      parts.push(chunk);
    }
    at += 12 + length;
    if (type === 'IEND') break;
  }
  return concat(parts);
}

function stripWebp(input: Uint8Array, mode: StripMode): Uint8Array {
  const parts: Uint8Array[] = [];
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  let at = 12;
  let removedExif = false;
  let vp8x: Uint8Array | null = null;
  while (at + 8 <= input.length) {
    const type = String.fromCharCode(...input.subarray(at, at + 4));
    const length = view.getUint32(at + 4, true);
    const padded = length + (length & 1);
    const chunk = input.slice(at, at + 8 + padded);
    if (type === 'EXIF') {
      if (mode === 'private') {
        const offset = startsWith(chunk, EXIF_HEADER, 8) ? 14 : 8;
        editTiff(chunk.subarray(offset, 8 + length), mode);
        parts.push(chunk);
      } else {
        removedExif = true;
      }
    } else if (type !== 'XMP ') {
      if (type === 'VP8X') vp8x = chunk;
      parts.push(chunk);
    }
    at += 8 + padded;
  }
  if (vp8x) {
    vp8x[8] = vp8x[8]! & ~0x04 & (removedExif ? ~0x08 : 0xff); // XMP flag off; EXIF flag off when it went
  }
  const body = concat(parts);
  const header = new Uint8Array(12);
  header.set(input.subarray(0, 4));
  new DataView(header.buffer).setUint32(4, body.length + 4, true);
  header.set(input.subarray(8, 12), 8);
  return concat([header, body]);
}

export function stripMetadata(input: Uint8Array, mode: StripMode): Uint8Array | null {
  switch (detectFormat(input)) {
    case 'jpeg':
      return stripJpeg(input, mode);
    case 'png':
      return stripPng(input, mode);
    case 'webp':
      return stripWebp(input, mode);
    default:
      return null;
  }
}
