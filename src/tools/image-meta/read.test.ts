// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rawParts } from './raw';
import { parseExifDate, readImage } from './read';

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));

describe('readImage', () => {
  it('turns tags into grouped rows and a summary', async () => {
    const info = await readImage(fixture('photo.jpg'));
    expect(info.format).toBe('jpeg');
    expect(info.width).toBe(64);
    const gps = info.rows.find((row) => row.name === 'GPSPosition');
    expect(gps?.value).toBe('25.033964° N, 121.564467° E');
    expect(gps?.private).toBe(true);
    const byName = Object.fromEntries(info.rows.map((row) => [row.name, row]));
    expect(byName.BodySerialNumber?.private).toBe(true);
    expect(byName.BodySerialNumber?.group).toBe('cam');
    expect(byName.ExposureTime?.group).toBe('exp');
    expect(byName.ExposureTime?.private).toBe(false);
    expect(byName.LensModel?.group).toBe('opt');
    expect(byName.creator?.private).toBe(true);
    expect(byName.City?.value).toBe('Taipei');
    expect(info.summary.camera).toBe('Apple iPhone 15 Pro');
    expect(info.summary.exposure).toBe('1/640 s · ISO 80');
    expect(info.summary.taken?.getFullYear()).toBe(2026);
  });

  it('reads PNG text chunks', async () => {
    const info = await readImage(fixture('photo.png'));
    expect(info.rows.find((row) => row.name === 'Author')?.private).toBe(true);
  });
});

describe('helpers', () => {
  it('parses EXIF dates with offsets', () => {
    expect(parseExifDate('2026:11:03 16:42:10', '+08:00')?.toISOString()).toBe('2026-11-03T08:42:10.000Z');
    expect(parseExifDate('nope')).toBeNull();
  });
});

// Built by fixtures/raw/make_raw.py; ExifTool reads the same values from each file.
describe('camera RAW files', () => {
  const cases: [string, string, string][] = [
    ['canon.cr3', 'cr3', 'Canon EOS R6'],
    ['nikon.nef', 'tiff', 'NIKON CORPORATION NIKON Z 6'],
    ['olympus.orf', 'orf', 'OLYMPUS CORPORATION E-M1MarkII'],
    ['fuji.raf', 'raf', 'FUJIFILM X-T5'],
  ];
  for (const [name, kind, camera] of cases) {
    it(`reads ${name}`, async () => {
      const bytes = fixture(`raw/${name}`);
      expect(rawParts(bytes)?.kind).toBe(kind);
      const info = await readImage(bytes);
      expect(info.format).toBeNull();
      expect(info.summary.camera).toBe(camera);
      expect(info.summary.taken).not.toBeNull();
      expect(info.summary.exposure).toBe('1/250 s · ISO 400');
      const byName = Object.fromEntries(info.rows.map((row) => [row.name, row]));
      expect(byName.BodySerialNumber?.value).toBe('012345678901');
      expect(byName.BodySerialNumber?.private).toBe(true);
      expect(byName.Artist?.private).toBe(true);
      expect(byName.LensModel?.value).toBe('RF24-105mm F4 L IS USM');
      expect(byName.GPSPosition?.value).toBe('25.033333° N, 121.550000° E');
      // The embedded preview is a JPEG the browser can show.
      expect(Array.from(info.preview?.subarray(0, 3) ?? [])).toEqual([0xff, 0xd8, 0xff]);
    });
  }

  // ExifTool 13.65 reads the same counts from these files (Canon CameraInfo, Nikon 0x00a7,
  // Sony enciphered 0x9050, FujiFilm ImageCount).
  const counts: [string, number, 'shutter' | 'images'][] = [
    ['canon.cr3', 12345, 'shutter'],
    ['nikon.nef', 54321, 'shutter'],
    ['sony.arw', 23456, 'shutter'],
    ['fuji.raf', 777, 'images'],
  ];
  for (const [name, value, kind] of counts) {
    it(`reads the shutter count from ${name}`, async () => {
      const info = await readImage(fixture(`raw/${name}`));
      expect(info.shutter).toEqual({ value, kind });
    });
  }

  it('shows no shutter count where the model layout is unknown', async () => {
    const info = await readImage(fixture('raw/olympus.orf'));
    expect(info.shutter).toBeNull();
    expect((await readImage(fixture('photo.jpg'))).shutter).toBeNull();
  });
});
