// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseExifDate, prettyName, readImage } from './read';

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
  it('prettifies tag names', () => {
    expect(prettyName('BodySerialNumber')).toBe('Body serial number');
    expect(prettyName('FNumber')).toBe('F number');
    expect(prettyName('ISOSpeedRatings')).toBe('ISO speed ratings');
  });
});
