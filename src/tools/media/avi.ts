/**
 * AVI (RIFF) support, written for this tool because Mediabunny does not read AVI.
 *
 * Only headers and chunk headers are read, through Blob slices, so multi-gigabyte recordings work
 * without loading the file into memory. Edits replace chunks with JUNK chunks of the same size, so
 * every offset in the file's indexes stays valid and the streams are copied untouched.
 */
import type { AudioInfo, MediaInfo, TagRow, VideoInfo } from './inspect';

const WINDOW = 1 << 20;

/** Reads small pieces of a Blob through a 1 MB window, so walking thousands of chunk headers stays fast. */
class Reader {
  private start = -1;
  private bytes = new Uint8Array(0);
  constructor(readonly file: Blob) {}

  async read(offset: number, length: number): Promise<DataView> {
    if (offset < this.start || offset + length > this.start + this.bytes.length) {
      this.start = offset;
      const end = Math.min(this.file.size, offset + Math.max(WINDOW, length));
      this.bytes = new Uint8Array(await this.file.slice(offset, end).arrayBuffer());
    }
    const at = offset - this.start;
    return new DataView(
      this.bytes.buffer,
      this.bytes.byteOffset + at,
      Math.min(length, this.bytes.length - at),
    );
  }
}

const fourcc = (view: DataView, at = 0) =>
  String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));

interface Chunk {
  id: string;
  /** Offset of the chunk header. */
  offset: number;
  /** Payload size, without the 8-byte header or the pad byte. */
  size: number;
  /** For RIFF and LIST chunks, the four-character list type. */
  type?: string;
}

/** The chunks directly inside [from, to). */
async function children(reader: Reader, from: number, to: number): Promise<Chunk[]> {
  const out: Chunk[] = [];
  let offset = from;
  while (offset + 8 <= to) {
    const head = await reader.read(offset, 12);
    if (head.byteLength < 8) break;
    const id = fourcc(head);
    const size = head.getUint32(4, true);
    const chunk: Chunk = { id, offset, size };
    if ((id === 'RIFF' || id === 'LIST') && head.byteLength >= 12) chunk.type = fourcc(head, 8);
    out.push(chunk);
    offset += 8 + size + (size & 1);
  }
  return out;
}

export async function isAvi(file: Blob): Promise<boolean> {
  if (file.size < 12) return false;
  const head = new DataView(await file.slice(0, 12).arrayBuffer());
  return fourcc(head) === 'RIFF' && fourcc(head, 8) === 'AVI ';
}

interface Stream {
  index: number;
  kind: 'vids' | 'auds' | string;
  handler: string;
  scale: number;
  rate: number;
  length: number;
  sampleSize: number;
  /** The strl LIST chunk. */
  list: Chunk;
  format: Uint8Array;
}

interface Layout {
  /** Top-level RIFF chunks: the first is RIFF AVI, OpenDML files add RIFF AVIX ones. */
  riffs: Chunk[];
  hdrl: Chunk;
  avih: DataView;
  streams: Stream[];
  odmlFrames: number | null;
  /** Chunks holding descriptive tags: LIST INFO anywhere in the header, plus IDIT and ISMP. */
  tagChunks: Chunk[];
  tags: TagRow[];
}

const INFO_NAMES: Record<string, [string, boolean]> = {
  INAM: ['title', false],
  IART: ['artist', true],
  IPRD: ['album', false],
  IGNR: ['genre', false],
  ICRD: ['date', false],
  ICMT: ['comment', true],
  ISBJ: ['description', true],
  ISFT: ['software', false],
  IENG: ['Engineer', true],
  ITCH: ['Technician', true],
  ICOP: ['Copyright', false],
  IKEY: ['Keywords', false],
  ISRC: ['Source', false],
  IPRT: ['track', false],
  IDIT: ['creationTime', true],
  ISMP: ['Timecode', false],
};

const latin = new TextDecoder('utf-8');
const text = (bytes: Uint8Array) => latin.decode(bytes).replace(/\0+$/, '').trim();

async function bytesOf(reader: Reader, offset: number, length: number): Promise<Uint8Array> {
  return new Uint8Array(await reader.file.slice(offset, offset + length).arrayBuffer());
}

async function layout(file: Blob): Promise<Layout> {
  const reader = new Reader(file);
  const riffs = (await children(reader, 0, file.size)).filter((chunk) => chunk.id === 'RIFF');
  const first = riffs[0];
  if (first?.type !== 'AVI ') throw new Error('not an AVI file');
  const top = await children(reader, first.offset + 12, Math.min(file.size, first.offset + 8 + first.size));
  const hdrl = top.find((chunk) => chunk.type === 'hdrl');
  if (!hdrl) throw new Error('no AVI header');
  const header = await children(reader, hdrl.offset + 12, hdrl.offset + 8 + hdrl.size);
  const avihChunk = header.find((chunk) => chunk.id === 'avih');
  if (!avihChunk) throw new Error('no AVI main header');
  const avih = new DataView((await bytesOf(reader, avihChunk.offset + 8, avihChunk.size)).buffer);

  const streams: Stream[] = [];
  let odmlFrames: number | null = null;
  const tagChunks: Chunk[] = [];
  const tags: TagRow[] = [];

  const readInfo = async (list: Chunk) => {
    tagChunks.push(list);
    for (const item of await children(reader, list.offset + 12, list.offset + 8 + list.size)) {
      const value = text(await bytesOf(reader, item.offset + 8, item.size));
      if (!value) continue;
      const [name, isPrivate] = INFO_NAMES[item.id] ?? [item.id, false];
      tags.push({ id: `raw/${item.id}`, name, value: value.slice(0, 300), private: isPrivate });
    }
  };

  for (const chunk of header) {
    if (chunk.type === 'strl') {
      const parts = await children(reader, chunk.offset + 12, chunk.offset + 8 + chunk.size);
      const strh = parts.find((part) => part.id === 'strh');
      const strf = parts.find((part) => part.id === 'strf');
      if (!strh || !strf) continue;
      const h = new DataView((await bytesOf(reader, strh.offset + 8, strh.size)).buffer);
      streams.push({
        index: streams.length,
        kind: fourcc(h, 0),
        handler: fourcc(h, 4),
        scale: h.getUint32(20, true),
        rate: h.getUint32(24, true),
        length: h.getUint32(32, true),
        sampleSize: h.byteLength >= 48 ? h.getUint32(44, true) : 0,
        list: chunk,
        format: await bytesOf(reader, strf.offset + 8, strf.size),
      });
    } else if (chunk.type === 'odml') {
      const dmlh = (await children(reader, chunk.offset + 12, chunk.offset + 8 + chunk.size)).find(
        (part) => part.id === 'dmlh',
      );
      if (dmlh && dmlh.size >= 4) {
        odmlFrames = new DataView((await bytesOf(reader, dmlh.offset + 8, 4)).buffer).getUint32(0, true);
      }
    } else if (chunk.type === 'INFO') {
      await readInfo(chunk);
    } else if (chunk.id === 'IDIT' || chunk.id === 'ISMP') {
      tagChunks.push(chunk);
      const value = text(await bytesOf(reader, chunk.offset + 8, chunk.size));
      const [name, isPrivate] = INFO_NAMES[chunk.id] ?? [chunk.id, false];
      if (value) tags.push({ id: `raw/${chunk.id}`, name, value, private: isPrivate });
    }
  }
  for (const chunk of top) if (chunk.type === 'INFO') await readInfo(chunk);
  return { riffs, hdrl, avih, streams, odmlFrames, tagChunks, tags };
}

const VIDEO_FOURCC: [RegExp, string][] = [
  [/^(H264|X264|AVC1|DAVC|V264)$/i, 'H.264'],
  [/^(HEVC|H265|X265|HVC1|HEV1)$/i, 'H.265'],
  [/^(MJPG|AVRN|LJPG|JPGL|DMB1)$/i, 'MJPEG'],
  [/^(XVID|DIVX|DX50|FMP4|MP4V|M4S2|3IV2)$/i, 'MPEG-4 (Xvid/DivX)'],
  [/^(DIV3|MP43|MP42|MPG4)$/i, 'MS-MPEG4'],
  [/^(WMV1|WMV2|WMV3|WVC1)$/i, 'WMV'],
  [/^(VP80)$/i, 'VP8'],
  [/^(VP90)$/i, 'VP9'],
  [/^(AV01)$/i, 'AV1'],
  [/^(MPG1|MPEG|PIM1)$/i, 'MPEG-1'],
  [/^(MPG2|MPG2|HDV\d)$/i, 'MPEG-2'],
  [/^(DVSD|DV25|DV50|CDVC)$/i, 'DV'],
  [/^(CVID)$/i, 'Cinepak'],
  [/^(IV50|IV41|IV32)$/i, 'Indeo'],
  [/^(HFYU|FFVH)$/i, 'HuffYUV'],
  [/^(FFV1)$/i, 'FFV1'],
];

const AUDIO_TAGS: Record<number, [string, string]> = {
  1: ['PCM', 'pcm'],
  2: ['MS ADPCM', 'adpcm'],
  3: ['PCM (float)', 'pcm'],
  6: ['A-law', 'alaw'],
  7: ['μ-law', 'ulaw'],
  17: ['IMA ADPCM', 'adpcm'],
  80: ['MPEG Audio', 'mp2'],
  85: ['MP3', 'mp3'],
  255: ['AAC', 'aac'],
  5648: ['AAC', 'aac'],
  28781: ['AAC', 'aac'],
  8192: ['AC-3', 'ac3'],
  8193: ['DTS', 'dts'],
};

function videoCodec(stream: Stream): string {
  const view = new DataView(stream.format.buffer);
  const compression = stream.format.length >= 20 ? fourcc(view, 16) : stream.handler;
  if (view.byteLength >= 20 && view.getUint32(16, true) === 0) return 'RGB (uncompressed)';
  for (const id of [compression, stream.handler]) {
    const match = VIDEO_FOURCC.find(([pattern]) => pattern.test(id.trim()));
    if (match) return match[1];
  }
  return compression.replace(/\0/g, '').trim() || stream.handler.trim();
}

function audioTag(stream: Stream): number {
  const view = new DataView(stream.format.buffer);
  if (view.byteLength < 2) return 0;
  const tag = view.getUint16(0, true);
  // WAVE_FORMAT_EXTENSIBLE: the real tag is the start of the sub-format GUID.
  if (tag === 0xfffe && view.byteLength >= 26) return view.getUint16(24, true);
  return tag;
}

function ratio(width: number, height: number): string {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const d = gcd(width, height) || 1;
  const [w, h] = [width / d, height / d];
  return w > 50 ? (width / height).toFixed(2) : `${w}:${h}`;
}

export async function inspectAvi(file: Blob): Promise<MediaInfo> {
  const avi = await layout(file);
  const vids = avi.streams.find((stream) => stream.kind === 'vids');
  const auds = avi.streams.find((stream) => stream.kind === 'auds');
  const microPerFrame = avi.avih.getUint32(0, true);
  let duration = 0;
  let video: VideoInfo | null = null;
  if (vids) {
    const format = new DataView(vids.format.buffer);
    const width = format.byteLength >= 8 ? format.getInt32(4, true) : avi.avih.getUint32(32, true);
    const height = Math.abs(
      format.byteLength >= 12 ? format.getInt32(8, true) : avi.avih.getUint32(36, true),
    );
    const fps = vids.scale ? vids.rate / vids.scale : microPerFrame ? 1e6 / microPerFrame : null;
    const frames = Math.max(avi.odmlFrames ?? 0, vids.length, avi.avih.getUint32(16, true));
    duration = fps ? frames / fps : 0;
    video = {
      codec: videoCodec(vids),
      codecKey: null,
      width,
      height,
      aspect: width && height ? ratio(width, height) : '',
      fps: fps && Number.isFinite(fps) ? fps : null,
      bitrate: null,
      colour: '',
      hdr: false,
    };
  }
  let audio: AudioInfo | null = null;
  if (auds) {
    const format = new DataView(auds.format.buffer);
    const tag = audioTag(auds);
    const known = AUDIO_TAGS[tag];
    const bits = format.byteLength >= 16 ? format.getUint16(14, true) : 0;
    const bytesPerSecond = format.byteLength >= 12 ? format.getUint32(8, true) : 0;
    audio = {
      codec: known
        ? known[1] === 'pcm' && bits
          ? `${known[0]} ${bits}-bit`
          : known[0]
        : `0x${tag.toString(16)}`,
      codecKey: known?.[1] ?? null,
      channels: format.byteLength >= 4 ? format.getUint16(2, true) : 0,
      sampleRate: format.byteLength >= 8 ? format.getUint32(4, true) : 0,
      bitrate: bytesPerSecond ? bytesPerSecond * 8 : null,
      language: '',
    };
    if (!duration && auds.rate) duration = (auds.length * auds.scale) / auds.rate;
  }
  return {
    container: 'AVI',
    mime: 'video/x-msvideo',
    duration,
    video,
    audio,
    tags: avi.tags,
    playable: false,
  };
}

/** Patches applied over the original bytes; sizes never change. */
type Patch = { offset: number; bytes: Uint8Array };

function junk(chunk: Chunk): Patch {
  // A JUNK header followed by zeros over the payload, so nothing of the old data remains.
  const bytes = new Uint8Array(8 + chunk.size);
  bytes.set([0x4a, 0x55, 0x4e, 0x4b], 0);
  new DataView(bytes.buffer).setUint32(4, chunk.size, true);
  return { offset: chunk.offset, bytes };
}

function rename(offset: number): Patch {
  return { offset, bytes: new Uint8Array([0x4a, 0x55, 0x4e, 0x4b]) };
}

function apply(file: Blob, patches: Patch[]): Blob {
  const sorted = [...patches].sort((a, b) => a.offset - b.offset);
  const parts: BlobPart[] = [];
  let at = 0;
  for (const patch of sorted) {
    if (patch.offset < at) continue;
    parts.push(file.slice(at, patch.offset), patch.bytes as Uint8Array<ArrayBuffer>);
    at = patch.offset + patch.bytes.length;
  }
  parts.push(file.slice(at));
  return new Blob(parts, { type: 'video/x-msvideo' });
}

/** The same file with every descriptive tag replaced by empty JUNK chunks. */
export async function removeAviTags(file: Blob): Promise<Blob> {
  const avi = await layout(file);
  return apply(file, avi.tagChunks.map(junk));
}

type Visit = (chunk: Chunk) => void;

/** Walks every chunk inside each movi list (including rec lists), calling visit for each data chunk. */
async function walkMovi(file: Blob, avi: Layout, visit: Visit, onProgress: (value: number) => void) {
  const reader = new Reader(file);
  for (const riff of avi.riffs) {
    const end = Math.min(file.size, riff.offset + 8 + riff.size);
    const top = await children(reader, riff.offset + 12, end);
    for (const movi of top.filter((chunk) => chunk.type === 'movi')) {
      const stack: [number, number][] = [[movi.offset + 12, Math.min(end, movi.offset + 8 + movi.size)]];
      while (stack.length) {
        const [from, to] = stack.pop() as [number, number];
        let offset = from;
        let steps = 0;
        while (offset + 8 <= to) {
          const head = await reader.read(offset, 12);
          if (head.byteLength < 8) break;
          const id = fourcc(head);
          const size = head.getUint32(4, true);
          if (id === 'LIST' && head.byteLength >= 12) {
            stack.push([offset + 12, Math.min(to, offset + 8 + size)]);
          } else {
            visit({ id, offset, size });
          }
          offset += 8 + size + (size & 1);
          if (++steps % 2000 === 0) onProgress(offset / file.size);
        }
      }
    }
  }
  onProgress(1);
}

const streamOf = (id: string) => (/^\d\d/.test(id) ? Number.parseInt(id.slice(0, 2), 10) : -1);

export class AviUnsupported extends Error {
  override name = 'AviUnsupported';
}

/** The audio stream, copied as it is: PCM and similar become WAV, MP3 and AC-3 their own raw files. */
export async function extractAviAudio(
  file: Blob,
  onProgress: (value: number) => void,
): Promise<{ blob: Blob; extension: string }> {
  const avi = await layout(file);
  const auds = avi.streams.find((stream) => stream.kind === 'auds');
  if (!auds) throw new AviUnsupported('no audio');
  const key = AUDIO_TAGS[audioTag(auds)]?.[1];
  if (key === 'aac' || key === 'dts' || !key) throw new AviUnsupported(`audio ${key ?? 'unknown'}`);
  const parts: Blob[] = [];
  let size = 0;
  await walkMovi(
    file,
    avi,
    (chunk) => {
      if (streamOf(chunk.id) === auds.index && /^\d\dw[bv]$/.test(chunk.id)) {
        parts.push(file.slice(chunk.offset + 8, chunk.offset + 8 + chunk.size));
        size += chunk.size;
      }
    },
    onProgress,
  );
  if (key === 'mp3' || key === 'mp2' || key === 'ac3') {
    const type = key === 'ac3' ? 'audio/ac3' : 'audio/mpeg';
    return { blob: new Blob(parts, { type }), extension: key };
  }
  // A WAV file's fmt chunk is the same WAVEFORMATEX structure AVI stores as the stream format.
  const fmt = auds.format;
  const head = new Uint8Array(12 + 8 + fmt.length + (fmt.length & 1) + 8);
  const view = new DataView(head.buffer);
  head.set([0x52, 0x49, 0x46, 0x46], 0);
  view.setUint32(4, head.length - 8 + size + (size & 1), true);
  head.set([0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20], 8);
  view.setUint32(16, fmt.length, true);
  head.set(fmt, 20);
  const dataAt = 20 + fmt.length + (fmt.length & 1);
  head.set([0x64, 0x61, 0x74, 0x61], dataAt);
  view.setUint32(dataAt + 4, size, true);
  const tail = size & 1 ? [new Uint8Array(1)] : [];
  return { blob: new Blob([head, ...parts, ...tail], { type: 'audio/wav' }), extension: 'wav' };
}

/** The same AVI without its audio: audio chunks, headers and index entries become JUNK. */
export async function silentAvi(file: Blob, onProgress: (value: number) => void): Promise<Blob> {
  const avi = await layout(file);
  const audioStreams = avi.streams.filter((stream) => stream.kind === 'auds');
  if (!audioStreams.length) throw new AviUnsupported('no audio');
  const kept = avi.streams.filter((stream) => stream.kind !== 'auds');
  // Removing a stream renumbers the ones after it; only files whose audio comes last can keep their numbering.
  if (kept.some((stream) => audioStreams.some((audio) => audio.index < stream.index)))
    throw new AviUnsupported('audio before video');
  const dropped = new Set(audioStreams.map((stream) => stream.index));
  const patches: Patch[] = audioStreams.map((stream) => junk(stream.list));
  // avih.dwStreams
  const streams = new Uint8Array(4);
  new DataView(streams.buffer).setUint32(0, kept.length, true);
  const reader = new Reader(file);
  const header = await children(reader, avi.hdrl.offset + 12, avi.hdrl.offset + 8 + avi.hdrl.size);
  const avih = header.find((chunk) => chunk.id === 'avih') as Chunk;
  patches.push({ offset: avih.offset + 8 + 24, bytes: streams });

  await walkMovi(
    file,
    avi,
    (chunk) => {
      const stream = /^ix\d\d$/.test(chunk.id) ? Number.parseInt(chunk.id.slice(2), 10) : streamOf(chunk.id);
      if (dropped.has(stream)) patches.push(rename(chunk.offset));
    },
    (value) => onProgress(value * 0.95),
  );

  // idx1 entries (16 bytes: id, flags, offset, size): drop the audio ones and pad with a JUNK chunk.
  const first = avi.riffs[0] as Chunk;
  const top = await children(reader, first.offset + 12, Math.min(file.size, first.offset + 8 + first.size));
  const idx1 = top.find((chunk) => chunk.id === 'idx1');
  if (idx1) {
    const entries = await bytesOf(reader, idx1.offset + 8, idx1.size);
    const keep: Uint8Array[] = [];
    for (let at = 0; at + 16 <= entries.length; at += 16) {
      const entry = entries.subarray(at, at + 16);
      if (!dropped.has(streamOf(String.fromCharCode(...entry.subarray(0, 4))))) keep.push(entry);
    }
    const removed = idx1.size - keep.length * 16;
    if (removed >= 8) {
      const bytes = new Uint8Array(8 + idx1.size);
      const view = new DataView(bytes.buffer);
      bytes.set([0x69, 0x64, 0x78, 0x31], 0);
      view.setUint32(4, keep.length * 16, true);
      keep.forEach((entry, i) => {
        bytes.set(entry, 8 + i * 16);
      });
      const junkAt = 8 + keep.length * 16;
      bytes.set([0x4a, 0x55, 0x4e, 0x4b], junkAt);
      view.setUint32(junkAt + 4, removed - 8, true);
      patches.push({ offset: idx1.offset, bytes });
    }
  }
  onProgress(1);
  return apply(file, patches);
}

/** The first frame of a Motion JPEG stream, for a preview picture. Null for other codecs. */
export async function aviPoster(file: Blob): Promise<Blob | null> {
  const avi = await layout(file);
  const vids = avi.streams.find((stream) => stream.kind === 'vids');
  if (!vids || videoCodec(vids) !== 'MJPEG') return null;
  const reader = new Reader(file);
  const first = avi.riffs[0] as Chunk;
  const top = await children(reader, first.offset + 12, Math.min(file.size, first.offset + 8 + first.size));
  const movi = top.find((chunk) => chunk.type === 'movi');
  if (!movi) return null;
  let offset = movi.offset + 12;
  const end = movi.offset + 8 + movi.size;
  for (let steps = 0; offset + 8 <= end && steps < 500; steps += 1) {
    const head = await reader.read(offset, 12);
    const id = fourcc(head);
    const size = head.getUint32(4, true);
    if (id === 'LIST') {
      offset += 12;
      continue;
    }
    if (streamOf(id) === vids.index && /^\d\dd[cb]$/.test(id) && size > 0) {
      return file.slice(offset + 8, offset + 8 + size, 'image/jpeg');
    }
    offset += 8 + size + (size & 1);
  }
  return null;
}
