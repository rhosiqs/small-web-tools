/** Read image metadata with ExifReader (loaded on first use) and shape it into rows for display. */
import { type RawKind, type RawParts, rawParts } from './raw';
import { jpegExifTiff, type ShutterCount, shutterCount } from './shutter';
import { detectFormat, type EditableFormat } from './strip';

export type Group = 'gps' | 'cam' | 'exp' | 'opt' | 'oth';
export const GROUPS: Group[] = ['gps', 'cam', 'exp', 'opt', 'oth'];

/** ExifReader's expanded output, typed loosely: groups of tags keyed by name. */
export type Tags = Record<string, Record<string, unknown> | undefined>;

export interface Row {
  id: string;
  group: Group;
  /** Tag name as stored, e.g. "BodySerialNumber". */
  name: string;
  value: string;
  private: boolean;
  map?: { lat: number; lon: number };
}

export interface Summary {
  camera: string;
  lens: string;
  taken: Date | null;
  exposure: string;
  colour: string;
}

export interface ImageInfo {
  rows: Row[];
  summary: Summary;
  format: EditableFormat | null;
  width: number | null;
  height: number | null;
  /** Camera RAW family, when the file is one. */
  raw: RawKind | null;
  /** The embedded preview JPEG of a RAW file, for browsers that cannot show the file itself. */
  preview: Uint8Array | null;
  /** From the maker notes, only for models whose layout is known. */
  shutter: ShutterCount | null;
}

const SKIP = new Set([
  'Exif IFD Pointer',
  'GPS Info IFD Pointer',
  'Interoperability IFD Pointer',
  'Thumbnail',
  'ExifVersion',
  'FlashpixVersion',
  'InteroperabilityIndex',
  'InteroperabilityVersion',
  'GPSVersionID',
  'ComponentsConfiguration',
  'GPSLatitude',
  'GPSLatitudeRef',
  'GPSLongitude',
  'GPSLongitudeRef',
  '_raw',
]);

const PRIVATE_NAME =
  /^GPS|Serial|Owner|Artist|creator|Creator|By-line|Author|Writer|DateTime|CreateDate|ModifyDate|DateCreated|MetadataDate|OffsetTime|SubSecTime|City|Country|Province|^State$|Sub-location|Location|Address|UniqueID|HostComputer|UserComment|MakerNote|Comment|Contact|Email|Phone|Copyright|Rights|ImageDescription|description|Title|Keywords/;

const CAMERA =
  /^(Make|Model|Software|BodySerialNumber|CameraOwnerName|HostComputer|SerialNumber|UniqueCameraModel)$/;
const EXPOSURE =
  /^(ExposureTime|FNumber|ISO.*|PhotographicSensitivity|ExposureProgram|ExposureBias.*|MeteringMode|Flash|WhiteBalance|ShutterSpeedValue|ApertureValue|BrightnessValue|ExposureMode|SceneCaptureType|LightSource|SensingMethod)$/;
const OPTICS = /^(FocalLength.*|Lens.*|MaxApertureValue|DigitalZoomRatio|SubjectDistance.*)$/;

function groupOf(name: string, source: string): Group {
  if (source === 'gps' || name.startsWith('GPS')) return 'gps';
  if (CAMERA.test(name)) return 'cam';
  if (EXPOSURE.test(name)) return 'exp';
  if (OPTICS.test(name)) return 'opt';
  return 'oth';
}

const describe = (tag: unknown): string => {
  if (tag && typeof tag === 'object' && 'description' in tag) {
    const description = (tag as { description: unknown }).description;
    if (typeof description === 'string' || typeof description === 'number') return String(description).trim();
  }
  return '';
};

export function formatCoordinate(value: number, positive: string, negative: string): string {
  return `${Math.abs(value).toFixed(6)}° ${value >= 0 ? positive : negative}`;
}

/** EXIF dates are "YYYY:MM:DD HH:MM:SS", optionally with an offset tag next to them. */
export function parseExifDate(value: string, offset?: string): Date | null {
  const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match;
  const zone = offset && /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : '';
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}${zone}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toRows(tags: Tags): Row[] {
  const rows: Row[] = [];
  const gps = tags.gps;
  const lat = gps?.Latitude;
  const lon = gps?.Longitude;
  if (typeof lat === 'number' && typeof lon === 'number') {
    rows.push({
      id: 'gps/position',
      group: 'gps',
      name: 'GPSPosition',
      value: `${formatCoordinate(lat, 'N', 'S')}, ${formatCoordinate(lon, 'E', 'W')}`,
      private: true,
      map: { lat, lon },
    });
  }
  const sources = ['exif', 'iptc', 'xmp', 'pngText', 'makerNotes', 'icc'] as const;
  const seen = new Set<string>();
  for (const source of sources) {
    const group = tags[source];
    if (!group) continue;
    for (const [name, tag] of Object.entries(group)) {
      if (SKIP.has(name) || seen.has(name)) continue;
      if (source === 'icc' && !/Description|Copyright|Device|Profile/.test(name)) continue;
      const value = describe(tag);
      if (!value) continue;
      seen.add(name);
      rows.push({
        id: `${source}/${name}`,
        group: groupOf(name, source),
        name,
        value: value.length > 400 ? `${value.slice(0, 400)}…` : value,
        private: source !== 'icc' && PRIVATE_NAME.test(name),
      });
    }
  }
  return rows;
}

export function summarise(tags: Tags): Summary {
  const exif = tags.exif ?? {};
  const make = describe(exif.Make);
  const model = describe(exif.Model);
  const camera = model
    ? make && !model.toLowerCase().startsWith(make.toLowerCase())
      ? `${make} ${model}`
      : model
    : make;
  const equivalent = describe(exif.FocalLengthIn35mmFilm);
  const focal = equivalent ? `${equivalent.replace(/\s*mm$/, '')} mm` : describe(exif.FocalLength);
  const aperture = describe(exif.FNumber);
  const lens = [focal, aperture].filter(Boolean).join(' ');
  const original = describe(exif.DateTimeOriginal) || describe(exif.DateTime);
  const taken = original ? parseExifDate(original, describe(exif.OffsetTimeOriginal)) : null;
  const time = describe(exif.ExposureTime);
  const iso = describe(exif.ISOSpeedRatings) || describe(exif.PhotographicSensitivity);
  const exposure = [time && `${time} s`, iso && `ISO ${iso}`].filter(Boolean).join(' · ');
  const icc = tags.icc;
  const colour = describe(icc?.['ICC Description']) || describe(exif.ColorSpace);
  return { camera, lens, taken, exposure, colour };
}

type Loader = (buffer: ArrayBuffer, options: { expanded: true }) => unknown;

const bufferOf = (bytes: Uint8Array) =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

function load(loader: Loader, bytes: Uint8Array): Tags {
  try {
    return loader(bufferOf(bytes), { expanded: true }) as Tags;
  } catch {
    // No readable metadata in this block.
    return {};
  }
}

/** Groups from several blocks merged; the first block that has a tag wins. */
function merge(parts: Tags[]): Tags {
  const merged: Tags = {};
  for (const part of parts) {
    for (const [group, tags] of Object.entries(part)) {
      if (!tags || typeof tags !== 'object') continue;
      merged[group] = { ...tags, ...merged[group] };
    }
  }
  return merged;
}

function countFor(bytes: Uint8Array, raw: RawParts | null, tags: Tags): ShutterCount | null {
  const exif = tags.exif ?? {};
  const make = describe(exif.Make);
  const model = describe(exif.Model);
  if (!make || !model) return null;
  if (raw?.kind === 'cr3') return shutterCount({ make, model, fileType: 'cr3', canonTiff: raw.canonNote });
  if (raw?.kind === 'raf') {
    const jpeg = raw.blocks[0]?.bytes;
    const tiff = jpeg ? jpegExifTiff(jpeg) : null;
    return tiff ? shutterCount({ make, model, fileType: 'other', tiff }) : null;
  }
  if (raw?.kind === 'tiff') return shutterCount({ make, model, fileType: 'other', tiff: bytes });
  if (raw) return null;
  const tiff = jpegExifTiff(bytes);
  return tiff ? shutterCount({ make, model, fileType: 'jpeg', tiff }) : null;
}

export async function readImage(bytes: Uint8Array): Promise<ImageInfo> {
  const { default: ExifReader } = await import('exifreader');
  const loader = ExifReader.load as unknown as Loader;
  const raw = rawParts(bytes);
  const blocks = raw?.blocks ?? [];
  const tags = blocks.length ? merge(blocks.map((block) => load(loader, block.bytes))) : load(loader, bytes);
  const all = tags as unknown as Record<string, Record<string, { value?: unknown }> | undefined>;
  const dimension = (key: 'Width' | 'Height') => {
    // A RAW file's own image headers describe previews, so only EXIF tells the sensor size.
    for (const group of raw ? ['exif'] : ['file', 'png', 'riff', 'exif']) {
      const tag =
        all[group]?.[`Image ${key}`] ??
        all[group]?.[`Image${key}`] ??
        all[group]?.[`Pixel${key === 'Width' ? 'X' : 'Y'}Dimension`];
      if (typeof tag?.value === 'number' && tag.value > 0) return tag.value;
    }
    return null;
  };
  const shutter = countFor(bytes, raw, tags);
  const rows = toRows(tags);
  if (shutter) {
    rows.push({
      id: 'makerNotes/shutter',
      group: 'cam',
      name: shutter.kind === 'images' ? 'ImageCount' : 'ShutterCount',
      value: String(shutter.value),
      private: false,
    });
  }
  return {
    rows,
    summary: summarise(tags),
    format: detectFormat(bytes),
    width: dimension('Width'),
    height: dimension('Height'),
    raw: raw?.kind ?? null,
    preview: raw?.preview ?? null,
    shutter,
  };
}
