/** Reads container, track and tag details with Mediabunny (loaded on first use). */
import type { Input, InputAudioTrack, InputFormat, InputVideoTrack, MetadataTags } from 'mediabunny';

export interface TagRow {
  id: string;
  /** A key from the tool's tag labels ("title", "location"…) or the raw tag name. */
  name: string;
  value: string;
  private: boolean;
}

export interface VideoInfo {
  codec: string;
  codecKey: string | null;
  width: number;
  height: number;
  aspect: string;
  fps: number | null;
  bitrate: number | null;
  colour: string;
  hdr: boolean;
}

export interface AudioInfo {
  codec: string;
  codecKey: string | null;
  channels: number;
  sampleRate: number;
  bitrate: number | null;
  language: string;
}

export interface MediaInfo {
  container: string;
  mime: string;
  duration: number;
  video: VideoInfo | null;
  audio: AudioInfo | null;
  tags: TagRow[];
  /** False when the browser can't play this container (AVI); the preview then shows a still or an icon. */
  playable?: boolean;
}

/** Shown for a tag stored in a binary form this tool doesn't decode. */
export const BINARY = '(binary)';

export const loadMediabunny = () => import('mediabunny');

export async function openInput(file: Blob): Promise<Input> {
  const { Input, BlobSource, ALL_FORMATS } = await loadMediabunny();
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
}

const VIDEO_CODECS: Record<string, string> = {
  avc: 'H.264',
  hevc: 'H.265',
  vp8: 'VP8',
  vp9: 'VP9',
  av1: 'AV1',
};
const AUDIO_CODECS: Record<string, string> = {
  aac: 'AAC',
  opus: 'Opus',
  mp3: 'MP3',
  vorbis: 'Vorbis',
  flac: 'FLAC',
  ac3: 'AC-3',
  eac3: 'E-AC-3',
  alaw: 'A-law',
  ulaw: 'μ-law',
};
const AVC_PROFILES: Record<number, string> = {
  66: 'Baseline',
  77: 'Main',
  88: 'Extended',
  100: 'High',
  110: 'High 10',
  122: 'High 4:2:2',
  244: 'High 4:4:4',
};
const AAC_TYPES: Record<string, string> = { '2': 'LC', '5': 'HE', '29': 'HE v2', '1': 'Main' };
const PRIMARIES: Record<string, string> = {
  bt709: 'BT.709',
  bt470bg: 'BT.601',
  smpte170m: 'BT.601',
  bt2020: 'BT.2020',
  smpte432: 'Display P3',
};

/** "avc1.640029" → "H.264 High@4.1"; "mp4a.40.2" → "AAC LC". */
export function describeCodec(
  key: string | null,
  parameters: string | null,
  kind: 'video' | 'audio',
): string {
  if (!key) return parameters ?? '';
  if (kind === 'video') {
    const name = VIDEO_CODECS[key] ?? key.toUpperCase();
    const avc = parameters && /^avc[13]\.([0-9a-f]{2})[0-9a-f]{2}([0-9a-f]{2})$/i.exec(parameters);
    if (avc?.[1] && avc[2]) {
      const profile = AVC_PROFILES[Number.parseInt(avc[1], 16)];
      const level = Number.parseInt(avc[2], 16) / 10;
      return profile ? `${name} ${profile}@${level.toFixed(1)}` : name;
    }
    return name;
  }
  if (key.startsWith('pcm')) return `PCM (${key.replace('pcm-', '')})`;
  const name = AUDIO_CODECS[key] ?? key.toUpperCase();
  const aac = parameters && /^mp4a\.40\.(\d+)$/.exec(parameters);
  return aac?.[1] && AAC_TYPES[aac[1]] ? `${name} ${AAC_TYPES[aac[1]]}` : name;
}

function ratio(width: number, height: number): string {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const d = gcd(width, height) || 1;
  const [w, h] = [width / d, height / d];
  return w > 50 ? (width / height).toFixed(2) : `${w}:${h}`;
}

async function readVideo(track: InputVideoTrack): Promise<VideoInfo> {
  const key = await track.getCodec();
  const [parameters, width, height, colour, hdr, stats] = await Promise.all([
    track.getCodecParameterString().catch(() => null),
    track.getDisplayWidth(),
    track.getDisplayHeight(),
    track.getColorSpace().catch(() => ({}) as VideoColorSpaceInit),
    track.hasHighDynamicRange().catch(() => false),
    track.computePacketStats(240).catch(() => null),
  ]);
  return {
    codec: describeCodec(key, parameters, 'video'),
    codecKey: key,
    width,
    height,
    aspect: ratio(width, height),
    fps: stats && Number.isFinite(stats.averagePacketRate) ? stats.averagePacketRate : null,
    bitrate: stats && Number.isFinite(stats.averageBitrate) ? stats.averageBitrate : null,
    colour: (colour.primaries && PRIMARIES[colour.primaries]) || colour.primaries || '',
    hdr,
  };
}

async function readAudio(track: InputAudioTrack): Promise<AudioInfo> {
  const key = await track.getCodec();
  const [parameters, channels, sampleRate, language, stats] = await Promise.all([
    track.getCodecParameterString().catch(() => null),
    track.getNumberOfChannels(),
    track.getSampleRate(),
    track.getLanguageCode().catch(() => 'und'),
    track.computePacketStats(400).catch(() => null),
  ]);
  return {
    codec: describeCodec(key, parameters, 'audio'),
    codecKey: key,
    channels,
    sampleRate,
    bitrate: stats && Number.isFinite(stats.averageBitrate) ? stats.averageBitrate : null,
    language,
  };
}

/** Raw keys already shown through Mediabunny's normalised fields, in any container. */
const COVERED = new Set(
  [
    '©nam',
    '©art',
    '©alb',
    'aart',
    'trkn',
    'disk',
    '©gen',
    '©day',
    '©cmt',
    '©lyr',
    'covr',
    'tmpo',
    'desc',
    '©des',
    'tit2',
    'tpe1',
    'talb',
    'tpe2',
    'trck',
    'tpos',
    'tcon',
    'tyer',
    'tdrc',
    'comm',
    'uslt',
    'apic',
    'tbpm',
    'tit3',
    'title',
    'artist',
    'album',
    'albumartist',
    'album_artist',
    'date',
    'genre',
    'tracknumber',
    'tracktotal',
    'totaltracks',
    'discnumber',
    'disctotal',
    'totaldiscs',
    'comment',
    'description',
    'lyrics',
    'bpm',
    'inam',
    'iart',
    'iprd',
    'icrd',
    'ignr',
    'icmt',
    'iprt',
    'trck',
    'metadata_block_picture',
  ].map((key) => key.toLowerCase()),
);

const RAW_NAMES: [RegExp, string, boolean][] = [
  [/xyz$|location|iso6709|^loci$/i, 'location', true],
  [/quicktime\.make$/i, 'make', true],
  [/quicktime\.model$/i, 'model', true],
  [/quicktime\.software$|^©swr$/i, 'software', false],
  [/quicktime\.creationdate$/i, 'creationTime', true],
  [/^©too$|^encoder$|^tsse$|^isft$|^vendor$|^encoded_by$|^tenc$/i, 'encoder', false],
  [/^cprt$|^©cpy$|copyright|^tcop$|^icop$/i, 'copyright', true],
  [/^©aut$|^author$|^iart$|composer|^tcom$|^©wrt$/i, 'author', true],
];

/** Text inside a QuickTime user-data atom: 16-bit length, 16-bit language, then text. */
function atomText(bytes: Uint8Array): string {
  if (bytes.length > 4) {
    const length = (bytes[0] ?? 0) * 256 + (bytes[1] ?? 0);
    if (length > 0 && length <= bytes.length - 4)
      return new TextDecoder().decode(bytes.subarray(4, 4 + length));
  }
  const text = new TextDecoder().decode(bytes);
  return /^[\p{L}\p{N}\p{P}\p{Zs}+\-/]*$/u.test(text) ? text : '';
}

/** 3GPP 'loci' atom: version, language, name, role, then 16.16 fixed longitude, latitude, altitude. */
export function parseLoci(bytes: Uint8Array): string {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 6;
  while (at < bytes.length && bytes[at] !== 0) at += 1;
  at += 2; // name terminator and role
  if (at + 8 > bytes.length) return '';
  const longitude = view.getInt32(at) / 65536;
  const latitude = view.getInt32(at + 4) / 65536;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return '';
  return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
}

function rawText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Uint8Array) return atomText(value);
  if (Array.isArray(value)) return value.map(rawText).filter(Boolean).join('; ');
  if (value && typeof value === 'object' && !('data' in value)) {
    return Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => typeof v === 'string')
      .map(([k, v]) => `${k}: ${v}`)
      .join('; ');
  }
  return '';
}

export function tagRows(tags: MetadataTags): TagRow[] {
  const rows: TagRow[] = [];
  const add = (name: string, value: string | number | undefined | null, isPrivate: boolean, id = name) => {
    const text = value === undefined || value === null ? '' : String(value).trim();
    if (!text || rows.some((row) => row.name === name && row.value === text)) return;
    rows.push({ id, name, value: text.length > 300 ? `${text.slice(0, 300)}…` : text, private: isPrivate });
  };
  add('title', tags.title, false);
  add('artist', tags.artist, true);
  add('albumArtist', tags.albumArtist, true);
  add('album', tags.album, false);
  add('genre', tags.genre, false);
  if (tags.trackNumber)
    add('track', tags.tracksTotal ? `${tags.trackNumber} / ${tags.tracksTotal}` : tags.trackNumber, false);
  if (tags.date && !Number.isNaN(tags.date.getTime()))
    add('date', tags.date.toISOString().slice(0, 10), false);
  add('description', tags.description, true);
  add('comment', tags.comment, true);
  add('lyrics', tags.lyrics, false);
  if (tags.creationTime && tags.creationTime.getFullYear() > 1971) {
    add('creationTime', tags.creationTime.toISOString().replace('T', ' ').slice(0, 19), true);
  }
  if (tags.images?.length) add('images', String(tags.images.length), false);
  for (const [key, value] of Object.entries(tags.raw ?? {})) {
    if (COVERED.has(key.toLowerCase())) continue;
    const known = RAW_NAMES.find(([pattern]) => pattern.test(key));
    let text = key === 'loci' && value instanceof Uint8Array ? parseLoci(value) : rawText(value);
    // A location we can't decode is still worth flagging: it gets removed with the rest.
    if (!text && known?.[1] === 'location' && value) text = BINARY;
    if (!text) continue;
    add(known?.[1] ?? key, text, known?.[2] ?? /owner|user|email|gps|serial/i.test(key), `raw/${key}`);
  }
  return rows;
}

function containerName(format: InputFormat): string {
  const name = format.name;
  return name === 'MP4' || name === 'QuickTime File Format'
    ? name === 'MP4'
      ? 'MP4'
      : 'QuickTime (MOV)'
    : name;
}

export async function inspectMedia(file: Blob): Promise<MediaInfo> {
  const { isAvi, inspectAvi } = await import('./avi');
  if (await isAvi(file)) return inspectAvi(file);
  const input = await openInput(file);
  try {
    const format = await input.getFormat();
    const [mime, duration, video, audio, tags] = await Promise.all([
      input.getMimeType().catch(() => ''),
      input.computeDuration().catch(() => 0),
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
      input.getMetadataTags().catch(() => ({}) as MetadataTags),
    ]);
    return {
      container: containerName(format),
      mime,
      duration,
      video: video ? await readVideo(video) : null,
      audio: audio ? await readAudio(audio) : null,
      tags: tagRows(tags),
    };
  } finally {
    input.dispose();
  }
}

/** 167.214 → "00:02:47.214"; with short=true → "02:47". */
export function clock(seconds: number, short = false): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '';
  const total = Math.round(seconds * 1000);
  const whole = Math.floor(short ? seconds : total / 1000);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (short) return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  return `${pad(h)}:${pad(m)}:${pad(s)}.${String(total % 1000).padStart(3, '0')}`;
}
