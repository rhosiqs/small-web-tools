import { Temporal } from 'temporal-polyfill';
import { describe, expect, it } from 'vitest';
import { addToDate, clock, countWorkingDays, diffDates, diffTimes } from './dates';

describe('date differences', () => {
  it('matches the design example', () => {
    const diff = diffDates(Temporal, '2026-12-15', '2027-02-17', false)!;
    expect(diff).toMatchObject({
      sign: 1,
      days: 64,
      years: 0,
      months: 2,
      remainderDays: 2,
      weeks: 9,
      weekRemainder: 1,
    });
    expect(diff.workingDays).toBe(46);
    expect(diff.hours).toBe(1536);
  });
  it('handles reversed order, inclusive end and leap years', () => {
    expect(diffDates(Temporal, '2024-03-01', '2024-02-01', false)).toMatchObject({ sign: -1, days: 29 });
    expect(diffDates(Temporal, '2026-01-01', '2026-01-01', true)).toMatchObject({ sign: 0, days: 1 });
    expect(diffDates(Temporal, '2026-02-30', '2026-03-01', false)).toBeNull();
  });
  it('counts working days in long ranges', () => {
    const a = Temporal.PlainDate.from('2026-01-05'); // Monday
    expect(countWorkingDays(a, a.add({ days: 14 }))).toBe(10);
    expect(countWorkingDays(a, a.add({ days: 3 }))).toBe(3);
  });
});

describe('times and adding', () => {
  it('wraps past midnight', () => {
    expect(diffTimes('09:30:00', '18:05:30')).toEqual({ seconds: 30930, nextDay: false });
    expect(diffTimes('22:00', '01:30')).toEqual({ seconds: 12600, nextDay: true });
    expect(diffTimes('25:00', '01:00')).toBeNull();
    expect(clock(30930)).toBe('08:35:30');
  });
  it('adds calendar units and working days', () => {
    expect(addToDate(Temporal, '2026-01-31', 1, 'months')?.toString()).toBe('2026-02-28');
    expect(addToDate(Temporal, '2026-12-15', 90, 'days')?.toString()).toBe('2027-03-15');
    expect(addToDate(Temporal, '2026-12-18', 1, 'workdays')?.toString()).toBe('2026-12-21');
    expect(addToDate(Temporal, '2026-12-21', -1, 'workdays')?.toString()).toBe('2026-12-18');
    expect(addToDate(Temporal, '2026-12-15', 1.5, 'days')).toBeNull();
  });
});
