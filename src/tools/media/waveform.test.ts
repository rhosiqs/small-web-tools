import { describe, expect, it } from 'vitest';
import { Peaks, sliceSize } from './waveform';

describe('peaks', () => {
  it('keeps the lowest, highest and average level of each slice', () => {
    // 2 samples per second, 2 per slice: one slice per second.
    const peaks = new Peaks(2, 8, 2, 2);
    peaks.add(0, Float32Array.of(0.5, -0.25, 0, 0, 1, 1, -1, 0), 0);
    peaks.add(1, Float32Array.of(0.1, 0.1), 2);
    const first = peaks.column([0], 0, 1);
    expect(first.min).toBeCloseTo(-0.25, 3);
    expect(first.max).toBeCloseTo(0.5, 3);
    expect(peaks.column([0], 2, 3)).toEqual({ min: 0, max: 1, rms: 1 });
    expect(peaks.column([0], 0, 4)).toMatchObject({ min: -1, max: 1 });
    expect(peaks.column([1], 0, 1)).toEqual({ min: 0, max: 0, rms: 0 });
    expect(peaks.column([1], 1, 2).rms).toBeCloseTo(0.1, 3);
    expect(peaks.column([0, 1], 1, 2).max).toBeCloseTo(0.1, 3);
    expect(peaks.top).toBe(1);
  });

  it('gives the same result however the audio is cut into pieces', () => {
    const samples = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 7) * (i / 1000));
    const whole = new Peaks(1, 1000, 1, 16);
    whole.add(0, samples, 0);
    const pieces = new Peaks(1, 1000, 1, 16);
    for (let at = 0; at < 1000; at += 37) pieces.add(0, samples.subarray(at, at + 37), at);
    for (let at = 0; at < 1000; at += 16)
      expect(pieces.column([0], at, at + 16)).toEqual(whole.column([0], at, at + 16));
  });

  it('ignores audio before the start and after the end', () => {
    const peaks = new Peaks(1, 4, 1, 2);
    peaks.add(0, Float32Array.of(1, 1, 0.5), -2);
    peaks.add(0, Float32Array.of(0.25, 1), 3);
    expect(peaks.column([0], 0, 2).max).toBeCloseTo(0.5, 3);
    expect(peaks.column([0], 2, 4).max).toBeCloseTo(0.25, 3);
  });

  it('keeps detail that does not shrink with the length of the file, within a memory limit', () => {
    const hour = 3600 * 48_000;
    expect(48_000 / sliceSize(hour / 60, 48_000, 2)).toBe(750);
    expect(48_000 / sliceSize(hour, 48_000, 2)).toBe(750);
    expect(((10 * hour) / sliceSize(10 * hour, 48_000, 2)) * 2).toBeLessThanOrEqual(8_000_000);
    expect(sliceSize(100, 48_000, 1)).toBe(1);
  });
});
