// @vitest-environment node
import { readFileSync } from 'node:fs';
import ExifReader from 'exifreader';
import { describe, expect, it } from 'vitest';
import { detectFormat, stripMetadata } from './strip';

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const tags = (bytes: Uint8Array) => ExifReader.load(bytes.buffer as ArrayBuffer, { expanded: true });
const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');

describe.each(['photo.jpg', 'photo.webp', 'photo.png'])('%s', (name) => {
  const original = fixture(name);

  it('starts with private details', () => {
    const before = tags(original);
    expect(before.gps?.Latitude).toBeCloseTo(25.034, 2);
    expect(text(original)).toContain('F2LXK0Q9N7');
  });

  it('removes private details but keeps camera settings', () => {
    const clean = stripMetadata(original, 'private')!;
    expect(detectFormat(clean)).toBe(detectFormat(original));
    const after = tags(clean);
    expect(after.gps).toBeUndefined();
    expect(after.exif?.Model?.description).toBe('iPhone 15 Pro');
    expect(after.exif?.ExposureTime?.description).toBe('1/640');
    expect(after.exif?.Orientation?.value).toBe(6);
    expect(after.exif?.BodySerialNumber).toBeUndefined();
    expect(after.exif?.DateTimeOriginal).toBeUndefined();
    expect(after.xmp).toBeUndefined();
    // Nothing private left anywhere in the bytes, not just unreachable.
    for (const secret of ['F2LXK0Q9N7', 'Alex Chen', 'SECRETMAKERNOTE', 'Taipei', '2026:11:03']) {
      expect(text(clean)).not.toContain(secret);
    }
  });

  it('removes everything but what the picture needs', () => {
    const clean = stripMetadata(original, 'all')!;
    const after = tags(clean);
    expect(after.gps).toBeUndefined();
    expect(after.exif?.Model).toBeUndefined();
    for (const secret of ['F2LXK0Q9N7', 'Alex Chen', 'iPhone', 'Apple']) {
      expect(text(clean)).not.toContain(secret);
    }
    if (name !== 'photo.png' && name !== 'photo.webp') expect(after.exif?.Orientation?.value).toBe(6);
  });
});

it('leaves unknown formats alone', () => {
  expect(stripMetadata(new Uint8Array([1, 2, 3, 4]), 'all')).toBeNull();
});
