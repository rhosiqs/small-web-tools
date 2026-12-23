import { describe, expect, it } from 'vitest';
import { Peaks } from './waveform';

describe('peaks', () => {
  it('keeps the lowest, highest and average level of each slice', () => {
    const peaks = new Peaks(2, 4, 2);
    peaks.add(0, Float32Array.of(0.5, -0.25, 0, 0, 1, 1, -1, 0), 0);
    peaks.add(1, Float32Array.of(0.1, 0.1), 2);
    expect(peaks.column(0, 0, 0.25)).toMatchObject({ min: -0.25, max: 0.5 });
    expect(peaks.column(0, 0.5, 0.75)).toEqual({ min: 0, max: 1, rms: 1 });
    expect(peaks.column(0, 0, 1)).toMatchObject({ min: -1, max: 1 });
    expect(peaks.column(1, 0, 0.25)).toEqual({ min: 0, max: 0, rms: 0 });
    expect(peaks.column(1, 0.25, 0.5).rms).toBeCloseTo(0.1);
    expect(peaks.top).toBe(1);
  });

  it('gives the same result however the audio is cut into pieces', () => {
    const samples = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 7) * (i / 1000));
    const whole = new Peaks(1, 64, 1000 / 64);
    whole.add(0, samples, 0);
    const pieces = new Peaks(1, 64, 1000 / 64);
    for (let at = 0; at < 1000; at += 37) pieces.add(0, samples.subarray(at, at + 37), at);
    for (let bucket = 0; bucket < 64; bucket += 1) {
      const [a, b] = [whole, pieces].map((peaks) => peaks.column(0, bucket / 64, (bucket + 1) / 64));
      expect(b?.min).toBe(a?.min);
      expect(b?.max).toBe(a?.max);
      expect(b?.rms).toBeCloseTo(a?.rms ?? -1, 6);
    }
  });

  it('ignores audio before the start and after the end', () => {
    const peaks = new Peaks(1, 2, 2);
    peaks.add(0, Float32Array.of(1, 1, 0.5), -2);
    peaks.add(0, Float32Array.of(0.25, 1), 3);
    expect(peaks.column(0, 0, 0.5).max).toBe(0.5);
    expect(peaks.column(0, 0.5, 1).max).toBe(0.25);
  });
});
