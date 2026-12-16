/**
 * Shutter count from camera maker notes, only where ExifTool's tag tables locate it for the exact
 * model (Image::ExifTool 13.65: Canon CameraInfo, Nikon 0x00a7, Sony 0x9050, FujiFilm 0x1438).
 * Anything else returns null: the tool shows nothing rather than a guess.
 */

export type CountSource = 'shutter' | 'images';

export interface ShutterCount {
  value: number;
  /** Fujifilm only records an image counter (ExifTool: ImageCount). */
  kind: CountSource;
}

export interface CountInput {
  make: string;
  model: string;
  /** 'cr3' when the maker note came from a CR3 CMT3 box; some Canon offsets differ by file type. */
  fileType: 'cr3' | 'jpeg' | 'other';
  /** A whole TIFF (from a RAW file or a JPEG's Exif segment) whose Exif IFD holds the maker note. */
  tiff?: Uint8Array;
  /** A Canon maker note stored as its own TIFF (CR3 CMT3). */
  canonTiff?: Uint8Array;
}

interface Reader {
  bytes: Uint8Array;
  view: DataView;
  little: boolean;
}

const reader = (bytes: Uint8Array, little: boolean): Reader => ({
  bytes,
  view: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
  little,
});

const tiffOrder = (bytes: Uint8Array) => (bytes[0] === 0x49 ? true : bytes[0] === 0x4d ? false : null);

interface Entry {
  tag: number;
  type: number;
  count: number;
  /** Position of the 4-byte value field. */
  field: number;
}

const SIZES: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

function entries(r: Reader, at: number): Entry[] {
  if (at < 0 || at + 2 > r.bytes.length) return [];
  const count = r.view.getUint16(at, r.little);
  if (count > 1000 || at + 2 + count * 12 > r.bytes.length) return [];
  return Array.from({ length: count }, (_, i) => {
    const entry = at + 2 + i * 12;
    return {
      tag: r.view.getUint16(entry, r.little),
      type: r.view.getUint16(entry + 2, r.little),
      count: r.view.getUint32(entry + 4, r.little),
      field: entry + 8,
    };
  });
}

/** Where an entry's data starts: inline when it fits in 4 bytes, else at base + offset. */
function dataAt(r: Reader, entry: Entry, base: number): { at: number; length: number } | null {
  const length = (SIZES[entry.type] ?? 1) * entry.count;
  const at = length <= 4 ? entry.field : base + r.view.getUint32(entry.field, r.little);
  return at >= 0 && at + length <= r.bytes.length ? { at, length } : null;
}

function uint(r: Reader, entry: Entry | undefined, base: number): number | null {
  if (!entry) return null;
  const data = dataAt(r, entry, base);
  if (!data) return null;
  if (entry.type === 3) return r.view.getUint16(data.at, r.little);
  if (entry.type === 4) return r.view.getUint32(data.at, r.little);
  return null;
}

function text(r: Reader, entry: Entry | undefined, base: number): string {
  if (!entry) return '';
  const data = dataAt(r, entry, base);
  if (!data) return '';
  return String.fromCharCode(...r.bytes.subarray(data.at, data.at + data.length)).replace(/\0.*$/s, '');
}

/** The maker note bytes of a TIFF: IFD0 -> Exif IFD -> 0x927c. */
function makerNote(tiff: Uint8Array): { at: number; length: number; r: Reader } | null {
  const little = tiffOrder(tiff);
  if (little === null || tiff.length < 8) return null;
  const r = reader(tiff, little);
  const ifd0 = entries(r, r.view.getUint32(4, little));
  const exif = uint(
    r,
    ifd0.find((e) => e.tag === 0x8769),
    0,
  );
  if (!exif) return null;
  const note = entries(r, exif).find((e) => e.tag === 0x927c);
  if (!note) return null;
  const data = dataAt(r, note, 0);
  return data ? { ...data, r } : null;
}

const valid = (value: number | null) =>
  value !== null && value > 0 && value !== 0xffff && value !== 0xffffffff ? value : null;

// --- Canon -------------------------------------------------------------------

interface CanonLayout {
  model: RegExp;
  offset: number | ((firmware: string, fileType: CountInput['fileType']) => number | null);
  /** CameraInfo must be this long and start with these bytes (the R3, R7, R10 and R100 rows). */
  block?: { length: number; start: [number, number] };
}

const CANON: CanonLayout[] = [
  { model: /\bEOS R3$/, offset: 0x0fa9, block: { length: 4608, start: [0xbb, 0xcc] } },
  { model: /\bEOS R[56]$/, offset: 0x0af1 },
  { model: /\bEOS (R6m2|R8|R50)$/, offset: 0x0d29 },
  { model: /\bEOS R(7|10)$/, offset: 0x0c93, block: { length: 4608, start: [0xbb, 0xcc] } },
  { model: /\bEOS R100$/, offset: 0x0acf, block: { length: 4608, start: [0xbb, 0xbb] } },
  {
    model: /\bEOS RP$/,
    offset: (firmware) => (firmware === '1.0.1' ? 0x095c : firmware >= '1.6.0' ? 0x0960 : null),
  },
  {
    model: /\bG5 X Mark II$/,
    offset: (_, fileType) => (fileType === 'jpeg' ? 0x0293 : fileType === 'cr3' ? 0x0a95 : null),
  },
];

/** Canon maker note IFD -> CameraInfo (0x000d) at the model's offset. */
function canonCount(r: Reader, ifd: number, base: number, input: CountInput): number | null {
  const layout = CANON.find((row) => row.model.test(input.model));
  if (!layout) return null;
  const list = entries(r, ifd);
  const info = list.find((e) => e.tag === 0x000d);
  const data = info && dataAt(r, info, base);
  if (!data) return null;
  if (layout.block) {
    const { length, start } = layout.block;
    if (data.length !== length || r.bytes[data.at] !== start[0] || r.bytes[data.at + 1] !== start[1])
      return null;
  }
  const firmware =
    /(\d+\.\d+\.\d+)/.exec(
      text(
        r,
        list.find((e) => e.tag === 0x0007),
        base,
      ),
    )?.[1] ?? '';
  const offset = typeof layout.offset === 'number' ? layout.offset : layout.offset(firmware, input.fileType);
  if (offset === null || offset + 4 > data.length) return null;
  return valid(r.view.getUint32(data.at + offset, r.little));
}

// --- Sony ---------------------------------------------------------------------

const SONY_9050: { model: RegExp; offset: number }[] = [
  {
    model:
      /^(ILCA-(68|77M2)|ILCE-(3000|3500|5000|5100|6000|7|7M2|7R|7S|QX1)|NEX-(3N|5N|5T|6|7|F3|VG20E|VG30E|VG900)|SLT-(A37|A57|A58|A65|A65V|A77|A77V|A99|A99V))\b/,
    offset: 0x0032,
  },
  {
    model: /^(ILCE-(6100A?|6300|6400A?|6500|6600|7C|7M3|7RM2|7RM3A?|7RM4A?|7SM2|9|9M2)|ILCA-99M2|ZV-E10)\b/,
    offset: 0x003a,
  },
  { model: /^(ILCE-(1\b|7M4|7RM5|7SM3)|ILME-FX3)/, offset: 0x003a },
  { model: /^(ILCE-(1M2|6700|7CM2|7CR|7M5|7RM6)|ILME-FX2)/, offset: 0x000a },
];

/** Sony enciphers 0x9050 with c = b³ mod 249 for bytes below 249; this is the inverse table. */
const SONY_DECIPHER = (() => {
  const table = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let b = 0; b < 249; b += 1) table[(b * b * b) % 249] = b;
  return table;
})();

function sonyCount(r: Reader, ifd: number, base: number, model: string): number | null {
  const row = SONY_9050.find((candidate) => candidate.model.test(model));
  if (!row) return null;
  const tag = entries(r, ifd).find((e) => e.tag === 0x9050);
  const data = tag && dataAt(r, tag, base);
  if (!data || row.offset + 4 > data.length) return null;
  // These bodies use this layout only with the mechanical shutter, marked by five zero bytes.
  if (
    /^ILCE-(1M2|7M5|7RM6)/.test(model) &&
    r.bytes.subarray(data.at, data.at + 5).some((byte) => byte !== 0)
  ) {
    return null;
  }
  const at = data.at + row.offset;
  const plain = Array.from(r.bytes.subarray(at, at + 4), (byte) => SONY_DECIPHER[byte] ?? byte);
  const value = (plain[0] ?? 0) | ((plain[1] ?? 0) << 8) | ((plain[2] ?? 0) << 16);
  return valid(value);
}

// --- Maker note dispatch --------------------------------------------------------

const ascii = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.subarray(at, at + length));

export function shutterCount(input: CountInput): ShutterCount | null {
  try {
    if (input.canonTiff) {
      const little = tiffOrder(input.canonTiff);
      if (little === null) return null;
      const r = reader(input.canonTiff, little);
      const value = canonCount(r, r.view.getUint32(4, little), 0, input);
      return value ? { value, kind: 'shutter' } : null;
    }
    if (!input.tiff) return null;
    const note = makerNote(input.tiff);
    if (!note) return null;
    const { at, r } = note;
    const make = input.make.toUpperCase();

    if (ascii(r.bytes, at, 7) === 'Nikon\0\x02') {
      // An embedded TIFF header at +10; the IFD it points to holds 0x00a7 ShutterCount.
      const base = at + 10;
      const little = tiffOrder(r.bytes.subarray(base));
      if (little === null) return null;
      const nikon = reader(r.bytes, little);
      const ifd = base + nikon.view.getUint32(base + 4, little);
      const value = valid(
        uint(
          nikon,
          entries(nikon, ifd).find((e) => e.tag === 0x00a7),
          base,
        ),
      );
      return value ? { value, kind: 'shutter' } : null;
    }
    if (/^(FUJIFILM|GENERALE)/.test(ascii(r.bytes, at, 8))) {
      // Always little-endian; offsets count from the start of the maker note.
      const fuji = reader(r.bytes, true);
      const ifd = at + fuji.view.getUint32(at + 8, true);
      const raw = uint(
        fuji,
        entries(fuji, ifd).find((e) => e.tag === 0x1438),
        at,
      );
      const value = raw === null ? null : valid(raw & 0x7fff);
      return value ? { value, kind: 'images' } : null;
    }
    if (make.startsWith('CANON')) {
      const value = canonCount(r, at, 0, input);
      return value ? { value, kind: 'shutter' } : null;
    }
    if (make.startsWith('SONY')) {
      const ifd = /^SONY (DSC|CAM|MOBILE)/.test(ascii(r.bytes, at, 11)) ? at + 12 : at;
      const value = sonyCount(r, ifd, 0, input.model);
      return value ? { value, kind: 'shutter' } : null;
    }
    return null;
  } catch {
    return null;
  }
}

/** The Exif TIFF inside a JPEG's APP1 segment. */
export function jpegExifTiff(bytes: Uint8Array): Uint8Array | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1] ?? 0;
    const length = ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0xe1 && ascii(bytes, at + 4, 6) === 'Exif\0\0') {
      return bytes.subarray(at + 10, at + 2 + length);
    }
    at += 2 + length;
  }
  return null;
}
