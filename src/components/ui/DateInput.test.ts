import { describe, expect, it } from 'vitest';
import { monthGrid, normaliseTime, parseIsoDate } from './DateInput';

describe('parseIsoDate', () => {
  it('accepts ISO dates with -, / or . and pads them', () => {
    expect(parseIsoDate('2026-12-16')).toBe('2026-12-16');
    expect(parseIsoDate(' 2026/1/5 ')).toBe('2026-01-05');
    expect(parseIsoDate('2024.02.29')).toBe('2024-02-29');
  });
  it('keeps years before 100 instead of moving them to the 1900s', () => {
    expect(parseIsoDate('0001-01-01')).toBe('0001-01-01');
    expect(parseIsoDate('0099-12-31')).toBe('0099-12-31');
  });
  it('rejects impossible or partial dates', () => {
    expect(parseIsoDate('2026-02-29')).toBeNull();
    expect(parseIsoDate('2026-13-01')).toBeNull();
    expect(parseIsoDate('2026-1')).toBeNull();
    expect(parseIsoDate('12/16/2026')).toBeNull();
  });
});

describe('monthGrid', () => {
  it('shows six Sunday-first weeks around the month', () => {
    const days = monthGrid('2026-12-16');
    expect(days).toHaveLength(42);
    expect(days[0]).toBe('2026-11-29');
    expect(days).toContain('2026-12-31');
    expect(new Date(`${days[0]}T00:00:00Z`).getUTCDay()).toBe(0);
  });
});

describe('normaliseTime', () => {
  it('pads hours and fills in seconds', () => {
    expect(normaliseTime('9:05')).toBe('09:05:00');
    expect(normaliseTime('23:59:59')).toBe('23:59:59');
    expect(normaliseTime('9：05')).toBe('09:05:00');
    expect(normaliseTime('24:00')).toBeNull();
    expect(normaliseTime('9')).toBeNull();
  });
});
