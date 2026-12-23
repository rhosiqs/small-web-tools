import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aviFrames, extractAviAudio, inspectAvi, isAvi, removeAviTags, silentAvi } from './avi';

const fixture = (name: string) => new Blob([readFileSync(`e2e/fixtures/${name}`)]);
const ascii = async (blob: Blob) => new TextDecoder('latin1').decode(await blob.arrayBuffer());
const noop = () => undefined;

describe('AVI', () => {
  it('recognises AVI and nothing else', async () => {
    expect(await isAvi(fixture('mjpeg-pcm.avi'))).toBe(true);
    expect(await isAvi(fixture('gps.jpg'))).toBe(false);
  });

  it('reads streams, duration and tags', async () => {
    const info = await inspectAvi(fixture('mjpeg-pcm.avi'));
    expect(info.container).toBe('AVI');
    expect(info.playable).toBe(false);
    expect(info.video).toMatchObject({ codec: 'MJPEG', width: 320, height: 240, fps: 10 });
    expect(info.audio).toMatchObject({ codec: 'PCM 16-bit', channels: 1, sampleRate: 22050 });
    expect(info.duration).toBeCloseTo(1, 1);
    expect(info.tags.map((tag) => [tag.name, tag.value])).toEqual(
      expect.arrayContaining([
        ['title', 'Test clip'],
        ['artist', 'Someone'],
        ['comment', 'private note'],
      ]),
    );
    const h264 = await inspectAvi(fixture('h264-mp3.avi'));
    expect(h264.video?.codec).toBe('H.264');
    expect(h264.audio?.codec).toBe('MP3');
  });

  it('removes tags without changing the size or the streams', async () => {
    const file = fixture('mjpeg-pcm.avi');
    const clean = await removeAviTags(file);
    expect(clean.size).toBe(file.size);
    const text = await ascii(clean);
    expect(text).not.toContain('Someone');
    expect(text).not.toContain('private note');
    expect((await inspectAvi(clean)).tags).toEqual([]);
  });

  it('copies PCM audio into a WAV file and MP3 audio into an MP3 file', async () => {
    const wav = await extractAviAudio(fixture('mjpeg-pcm.avi'), noop);
    expect(wav.extension).toBe('wav');
    const head = new DataView(await wav.blob.slice(0, 44).arrayBuffer());
    expect(await ascii(wav.blob.slice(0, 4))).toBe('RIFF');
    expect(head.getUint32(4, true)).toBe(wav.blob.size - 8);
    expect(head.getUint32(40, true)).toBe(22050 * 2);
    const mp3 = await extractAviAudio(fixture('h264-mp3.avi'), noop);
    expect(mp3.extension).toBe('mp3');
    expect(mp3.blob.size).toBeGreaterThan(5000);
    await expect(extractAviAudio(fixture('aac.avi'), noop)).rejects.toThrow('audio aac');
  });

  it('removes the audio stream', async () => {
    const file = fixture('mjpeg-pcm.avi');
    const silent = await silentAvi(file, noop);
    expect(silent.size).toBe(file.size);
    const info = await inspectAvi(silent);
    expect(info.audio).toBeNull();
    expect(info.video?.codec).toBe('MJPEG');
    expect(await ascii(silent)).not.toMatch(/01wb/);
  });

  it('finds every Motion JPEG frame, so the picture can follow the playhead', async () => {
    const first: Blob[] = [];
    const frames = await aviFrames(fixture('mjpeg-pcm.avi'), (frame) => first.push(frame));
    expect(frames).toHaveLength(10);
    expect(first).toEqual([frames?.[0]]);
    for (const frame of frames ?? []) {
      const bytes = new Uint8Array(await frame.slice(0, 2).arrayBuffer());
      expect([...bytes]).toEqual([0xff, 0xd8]);
    }
    expect(await aviFrames(fixture('h264-mp3.avi'), noop)).toBeNull();
  });
});
