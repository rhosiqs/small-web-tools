import { describe, expect, it, vi } from 'vitest';
import {
  estimateMp3Duration,
  parseID3v1,
  parseID3v2,
} from '../components/AudioMeta/lib/id3.js';
import { parseFlac, parseM4a, parseOgg, parseWav } from '../components/AudioMeta/lib/audioFormats.js';
import { parseAudioFile } from '../components/AudioMeta/lib/parseAudioFile.js';
import { stripMp3Metadata } from '../components/AudioMeta/lib/stripMetadata.js';
import { getTagLabel } from '../components/AudioMeta/lib/tagLabels.js';
import {
  attachAudioPreviewUrl,
  createReplacementAudioUrl,
  revokeAudioFileUrls,
} from '../components/AudioMeta/lib/audioObjectUrls.js';
import { formatBytes, formatDuration } from '../lib/mediaMetadataFormatters.js';

function writeAscii(target, offset, value) {
  for (let index = 0; index < value.length; index += 1) {
    target[offset + index] = value.charCodeAt(index);
  }
}

function representativeWav() {
  const bytes = new Uint8Array(48);
  const view = new DataView(bytes.buffer);
  writeAscii(bytes, 0, 'RIFF');
  view.setUint32(4, 40, true);
  writeAscii(bytes, 8, 'WAVE');
  writeAscii(bytes, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, 48_000, true);
  view.setUint32(28, 192_000, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeAscii(bytes, 36, 'data');
  view.setUint32(40, 4, true);
  return bytes;
}

function representativeFlac() {
  const bytes = new Uint8Array(42);
  writeAscii(bytes, 0, 'fLaC');
  bytes[4] = 0x80;
  bytes[7] = 34;
  const sampleRate = 48_000;
  const channelsMinusOne = 1;
  const bitsMinusOne = 15;
  const totalSamples = 96_000;
  bytes[18] = sampleRate >> 12;
  bytes[19] = sampleRate >> 4;
  bytes[20] = ((sampleRate & 0x0f) << 4) | (channelsMinusOne << 1) | (bitsMinusOne >> 4);
  bytes[21] = ((bitsMinusOne & 0x0f) << 4) | ((totalSamples / 4294967296) & 0x0f);
  new DataView(bytes.buffer).setUint32(22, totalSamples);
  return bytes;
}

describe('audio metadata domain', () => {
  it('parses ID3v1 fields and track numbers', () => {
    const bytes = new Uint8Array(128);
    writeAscii(bytes, 0, 'TAG');
    writeAscii(bytes, 3, 'Example title');
    writeAscii(bytes, 33, 'Example artist');
    bytes[125] = 0;
    bytes[126] = 7;
    bytes[127] = 17;

    expect(parseID3v1(bytes)).toMatchObject({
      hasV1: true,
      tags: {
        TIT2: 'Example title',
        TPE1: 'Example artist',
        TRCK: '7',
        TCON: 'Rock',
      },
    });
  });

  it('parses representative UTF-8 ID3v2 text frames', () => {
    const text = new TextEncoder().encode('Example song');
    const frameSize = text.length + 1;
    const bytes = new Uint8Array(10 + 10 + frameSize);
    writeAscii(bytes, 0, 'ID3');
    bytes[3] = 3;
    bytes[9] = 10 + frameSize;
    writeAscii(bytes, 10, 'TIT2');
    bytes[17] = frameSize;
    bytes[20] = 3;
    bytes.set(text, 21);

    expect(parseID3v2(bytes).tags).toEqual({ TIT2: 'Example song' });
  });

  it.each([
    ['a small cover', 1024],
    // Above the ~100 KB argument-spread ceiling that used to raise RangeError
    // inside an empty catch, silently dropping artwork for ordinary files.
    ['a full-size cover', 400 * 1024],
  ])('extracts APIC artwork for %s', (_label, imageBytes) => {
    const mime = 'image/jpeg';
    // encoding + mime + NUL + picture type + description NUL + image
    const frameSize = 1 + mime.length + 1 + 1 + 1 + imageBytes;
    const bytes = new Uint8Array(10 + 10 + frameSize);
    writeAscii(bytes, 0, 'ID3');
    bytes[3] = 3;
    const tagSize = 10 + frameSize;
    bytes[6] = (tagSize >> 21) & 0x7f;
    bytes[7] = (tagSize >> 14) & 0x7f;
    bytes[8] = (tagSize >> 7) & 0x7f;
    bytes[9] = tagSize & 0x7f;
    writeAscii(bytes, 10, 'APIC');
    new DataView(bytes.buffer).setUint32(14, frameSize, false);

    let cursor = 20;
    bytes[cursor] = 0; // Latin-1 encoding
    cursor += 1;
    writeAscii(bytes, cursor, mime);
    cursor += mime.length;
    bytes[cursor] = 0; // mime terminator
    cursor += 1;
    bytes[cursor] = 3; // picture type: front cover
    cursor += 1;
    bytes[cursor] = 0; // empty description
    cursor += 1;
    bytes.fill(0x41, cursor, cursor + imageBytes);

    const { coverArt } = parseID3v2(bytes);
    expect(coverArt).toMatch(/^data:image\/jpeg;base64,/u);
    expect(coverArt.length).toBeGreaterThan(imageBytes);
  });

  it('returns empty metadata for malformed input', () => {
    expect(parseID3v2(new Uint8Array([1, 2, 3]))).toEqual({ tags: {}, coverArt: null });
    expect(parseWav(new Uint8Array([1, 2, 3]))).toEqual({ tags: {}, technical: {}, coverArt: null });
  });

  it('parses representative WAV and FLAC technical metadata', () => {
    expect(parseWav(representativeWav()).technical).toMatchObject({
      numChannels: 2,
      sampleRate: 48_000,
      bitsPerSample: 16,
      durationSec: 4 / 192_000,
    });
    expect(parseFlac(representativeFlac()).technical).toMatchObject({
      numChannels: 2,
      sampleRate: 48_000,
      bitsPerSample: 16,
      durationSec: 2,
    });
  });

  it('dispatches a parsed file and settles HTML audio probing once', async () => {
    const originalAudio = globalThis.Audio;
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    const revokeObjectURL = vi.fn();
    URL.createObjectURL = vi.fn(() => 'blob:probe');
    URL.revokeObjectURL = revokeObjectURL;
    globalThis.Audio = class {
      set src(_value) {
        queueMicrotask(() => this.onerror?.());
      }
    };

    try {
      const bytes = representativeWav();
      const result = await parseAudioFile({
        name: 'sample.wav',
        size: bytes.byteLength,
        type: 'audio/wav',
        arrayBuffer: async () => bytes.buffer,
      });
      expect(result).toMatchObject({ format: 'WAV', ext: 'wav' });
      expect(result.technical.sampleRate).toBe(48_000);
      const emptyBytes = new Uint8Array(16);
      const fallbackFormats = await Promise.all([
        ['voice.opus', 'Opus'],
        ['archive.wma', 'WMA/ASF'],
        ['legacy.aiff', 'AIFF'],
        ['unknown.bin', 'BIN'],
      ].map(async ([name, format]) => {
        const parsed = await parseAudioFile({
          name,
          size: emptyBytes.byteLength,
          type: 'application/octet-stream',
          arrayBuffer: async () => emptyBytes.buffer,
        });
        return [parsed.format, format];
      }));
      expect(fallbackFormats).toEqual([
        ['Opus', 'Opus'],
        ['WMA/ASF', 'WMA/ASF'],
        ['AIFF', 'AIFF'],
        ['BIN', 'BIN'],
      ]);
      expect(revokeObjectURL).toHaveBeenCalledTimes(5);
    } finally {
      globalThis.Audio = originalAudio;
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('formats shared metadata values and tag labels defensively', () => {
    expect(formatBytes(1_536)).toBe('1.5 KB');
    expect(formatBytes(1024 ** 6)).toMatch(/TB$/u);
    expect(formatDuration(3_661)).toBe('1:01:01');
    expect(formatDuration(Number.NaN)).toBe('\u2014');
    expect(getTagLabel('TIT2')).toBe('Title');
    expect(getTagLabel('VC_CUSTOM')).toBe('CUSTOM');
  });

  it('estimates constant-bitrate MP3 duration from a valid frame header', () => {
    const bytes = new Uint8Array([0xff, 0xfb, 0x90, 0x00, 0x00]);

    expect(estimateMp3Duration(bytes, 16_000)).toMatchObject({
      bitrate: '128 kbps',
      sampleRate: 44_100,
      durationSec: 1,
    });
  });

  it('strips leading ID3v2 and trailing ID3v1 data without touching audio bytes', () => {
    const bytes = new Uint8Array(10 + 4 + 3 + 128);
    writeAscii(bytes, 0, 'ID3');
    bytes[9] = 4;
    bytes.set([9, 8, 7], 14);
    writeAscii(bytes, 17, 'TAG');

    expect([...new Uint8Array(stripMp3Metadata(bytes.buffer))]).toEqual([9, 8, 7]);
  });

  it('also strips the footer of an ID3v2.4 tag that declares one', () => {
    // The tag size excludes both the 10-byte header and the 10-byte footer, so
    // a footer left behind would sit in front of the first MPEG frame.
    const bytes = new Uint8Array(10 + 4 + 10 + 3);
    writeAscii(bytes, 0, 'ID3');
    bytes[3] = 4;
    bytes[5] = 0x10;
    bytes[9] = 4;
    writeAscii(bytes, 14, '3DI');
    bytes[17] = 4;
    bytes[19] = 0x10;
    bytes[23] = 4;
    bytes.set([0xff, 0xfb, 0x90], 24);

    expect([...new Uint8Array(stripMp3Metadata(bytes.buffer))]).toEqual([0xff, 0xfb, 0x90]);
  });

  it('refuses to produce an empty file from a tag that claims more bytes than exist', () => {
    const bytes = new Uint8Array(10 + 3);
    writeAscii(bytes, 0, 'ID3');
    bytes[3] = 3;
    bytes[8] = 0x7f;

    expect(() => stripMp3Metadata(bytes.buffer)).toThrow();
  });

  it('makes preview and derived URL ownership explicit', () => {
    const createObjectUrl = vi.fn()
      .mockReturnValueOnce('blob:preview')
      .mockReturnValueOnce('blob:replacement');
    const revokeObjectUrl = vi.fn();
    const record = attachAudioPreviewUrl(
      { arrayBuffer: new Uint8Array([1]).buffer, strippedInfo: null },
      { type: 'audio/mpeg' },
      createObjectUrl,
    );

    expect(record.objectUrl).toBe('blob:preview');
    expect(createReplacementAudioUrl('blob:old', new Blob(), createObjectUrl, revokeObjectUrl))
      .toBe('blob:replacement');
    revokeAudioFileUrls({ ...record, strippedInfo: { url: 'blob:replacement' } }, revokeObjectUrl);
    expect(revokeObjectUrl.mock.calls).toEqual([
      ['blob:old'],
      ['blob:preview'],
      ['blob:replacement'],
    ]);
  });
});

const ascii = (text) => Array.from(text, (character) => character.charCodeAt(0));
const u16be = (value) => [(value >> 8) & 0xff, value & 0xff];
const u32be = (value) => [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
const u32le = (value) => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];
const atom = (type, ...payload) => {
  const body = payload.flat();
  return [...u32be(body.length + 8), ...ascii(type), ...body];
};

function vorbisComments(comments) {
  const encoder = new TextEncoder();
  const vendor = encoder.encode('test vendor');
  return [
    ...u32le(vendor.length), ...vendor, ...u32le(comments.length),
    ...comments.flatMap((comment) => {
      const bytes = encoder.encode(comment);
      return [...u32le(bytes.length), ...bytes];
    }),
  ];
}

function oggPage(packet, granule, sequence) {
  const lacing = [];
  for (let left = packet.length; ; left -= 255) {
    lacing.push(Math.min(left, 255));
    if (left < 255) break;
  }
  return [
    ...ascii('OggS'), 0, sequence === 0 ? 2 : 0,
    ...u32le(granule), ...u32le(0), ...u32le(7), ...u32le(sequence), ...u32le(0),
    lacing.length, ...lacing, ...packet,
  ];
}

describe('M4A and Ogg technical metadata', () => {
  it('reads channels and sample rate from the M4A sample description', () => {
    const mp4a = atom('mp4a',
      new Array(6).fill(0), u16be(1), new Array(8).fill(0),
      u16be(2), u16be(16), new Array(4).fill(0), u32be(44100 * 65536));
    const stsd = atom('stsd', new Array(4).fill(0), u32be(1), mp4a);
    const file = new Uint8Array(atom('moov',
      atom('trak', atom('mdia', atom('minf', atom('stbl', stsd))))));

    expect(parseM4a(file).technical).toMatchObject({ numChannels: 2, sampleRate: 44100, bitsPerSample: 16 });
  });

  it('reads Vorbis identification, comments that span pages, and duration', () => {
    const identification = [1, ...ascii('vorbis'), ...u32le(0), 2, ...u32le(44100), ...u32le(0), ...u32le(112000), ...u32le(0), 0xb8, 1];
    // A long comment forces the packet across lacing values of 255.
    const comments = [3, ...ascii('vorbis'), ...vorbisComments(['TITLE=Ogg Title', 'ARTIST=Ogg Artist', `COMMENT=${'x'.repeat(600)}`]), 1];
    const file = new Uint8Array([
      ...oggPage(identification, 0, 0),
      ...oggPage(comments, 0, 1),
      ...oggPage([0, 0, 0], 132300, 2),
    ]);

    const parsed = parseOgg(file);
    expect(parsed.technical).toMatchObject({ numChannels: 2, sampleRate: 44100, durationSec: 3, bitrate: '112 kbps' });
    expect(parsed.tags).toMatchObject({ TIT2: 'Ogg Title', TPE1: 'Ogg Artist' });
  });

  it('reads Opus channels, tags and pre-skip-adjusted duration', () => {
    const head = [...ascii('OpusHead'), 1, 1, 0x38, 0x01, ...u32le(48000), 0, 0, 0];
    const tags = [...ascii('OpusTags'), ...vorbisComments(['TITLE=Opus Title'])];
    const file = new Uint8Array([
      ...oggPage(head, 0, 0),
      ...oggPage(tags, 0, 1),
      ...oggPage([0], 144000 + 312, 2),
    ]);

    const parsed = parseOgg(file);
    expect(parsed.technical).toMatchObject({ numChannels: 1, sampleRate: 48000, durationSec: 3, audioFormat: 'Opus' });
    expect(parsed.tags).toMatchObject({ TIT2: 'Opus Title' });
  });

  it('returns empty metadata for data that is not Ogg', () => {
    expect(parseOgg(new Uint8Array([1, 2, 3]))).toEqual({ technical: {}, tags: {}, coverArt: null });
  });
});
