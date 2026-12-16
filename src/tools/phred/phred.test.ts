import { describe, expect, it } from 'vitest';
import { errorFromQ, fastqChar, formatAccuracy, formatProbability, PhredError, readQuality } from './phred';

describe('phred', () => {
  it('converts scores and probabilities', () => {
    expect(readQuality('q', '30', 33).q).toBe(30);
    expect(readQuality('q', 'Q40', 33).q).toBe(40);
    expect(readQuality('p', '0.001', 33).q).toBeCloseTo(30);
    expect(errorFromQ(20)).toBeCloseTo(0.01);
  });

  it('reads FASTQ characters with either offset', () => {
    expect(readQuality('fastq', 'I', 33).q).toBe(40);
    expect(readQuality('fastq', 'h', 64).q).toBe(40);
    expect(() => readQuality('fastq', '!', 64)).toThrow(PhredError);
  });

  it('averages a FASTQ string by error probability', () => {
    const summary = readQuality('fastq', 'II+', 33);
    expect(summary.length).toBe(3);
    expect(summary.minQ).toBe(10);
    expect(summary.q).toBeCloseTo(-10 * Math.log10((1e-4 * 2 + 0.1) / 3));
  });

  it('rejects out-of-range input', () => {
    expect(() => readQuality('q', '-1', 33)).toThrow(PhredError);
    expect(() => readQuality('q', '301', 33)).toThrow(PhredError);
    expect(() => readQuality('p', '0', 33)).toThrow(PhredError);
    expect(() => readQuality('p', '1.5', 33)).toThrow(PhredError);
  });

  it('formats like the design table', () => {
    expect(formatProbability(1)).toBe('1');
    expect(formatProbability(errorFromQ(3))).toBe('0.501');
    expect(formatProbability(errorFromQ(37))).toBe('2.00 × 10⁻⁴');
    expect(formatAccuracy(errorFromQ(30))).toBe('99.9%');
    expect(formatAccuracy(errorFromQ(60))).toBe('99.9999%');
    expect(formatAccuracy(1)).toBe('0%');
    expect(fastqChar(30, 33)).toBe('?');
    expect(fastqChar(70, 64)).toBe(null);
  });
});
