import type { Temporal } from 'temporal-polyfill';
import type { TemporalApi } from '@/lib/temporal';

export interface DateDiff {
  sign: -1 | 0 | 1;
  days: number;
  years: number;
  months: number;
  remainderDays: number;
  weeks: number;
  weekRemainder: number;
  workingDays: number;
  hours: number;
}

const isWeekday = (date: Temporal.PlainDate) => date.dayOfWeek <= 5;

/** Count Monday–Friday days in [from, to) without walking every day of long ranges. */
export function countWorkingDays(from: Temporal.PlainDate, to: Temporal.PlainDate): number {
  const total = from.until(to, { largestUnit: 'days' }).days;
  const fullWeeks = Math.floor(total / 7);
  let count = fullWeeks * 5;
  let cursor = from.add({ days: fullWeeks * 7 });
  for (let i = 0; i < total % 7; i += 1) {
    if (isWeekday(cursor)) count += 1;
    cursor = cursor.add({ days: 1 });
  }
  return count;
}

/** Difference between two dates; with `inclusive` the end day itself is counted too. */
export function diffDates(T: TemporalApi, start: string, end: string, inclusive: boolean): DateDiff | null {
  let a: Temporal.PlainDate;
  let b: Temporal.PlainDate;
  try {
    a = T.PlainDate.from(start, { overflow: 'reject' });
    b = T.PlainDate.from(end, { overflow: 'reject' });
  } catch {
    return null;
  }
  const order = T.PlainDate.compare(a, b);
  const sign = (order === 0 ? 0 : order < 0 ? 1 : -1) as DateDiff['sign'];
  const lo = sign < 0 ? b : a;
  const hi = (sign < 0 ? a : b).add({ days: inclusive ? 1 : 0 });
  const days = lo.until(hi, { largestUnit: 'days' }).days;
  const ymd = lo.until(hi, { largestUnit: 'years' });
  return {
    sign,
    days,
    years: ymd.years,
    months: ymd.months,
    remainderDays: ymd.days,
    weeks: Math.floor(days / 7),
    weekRemainder: days % 7,
    workingDays: countWorkingDays(lo, hi),
    hours: days * 24,
  };
}

export function parseSeconds(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time.trim());
  if (!match) return null;
  const [h, m, s] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  if (h > 23 || m > 59 || s > 59) return null;
  return h * 3600 + m * 60 + s;
}

/** Duration from start to end time; an earlier end time means the next day. */
export function diffTimes(start: string, end: string): { seconds: number; nextDay: boolean } | null {
  const a = parseSeconds(start);
  const b = parseSeconds(end);
  if (a === null || b === null) return null;
  const nextDay = b < a;
  return { seconds: nextDay ? b + 86_400 - a : b - a, nextDay };
}

export const clock = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

export type Unit = 'days' | 'weeks' | 'months' | 'years' | 'workdays';
export const UNITS: readonly Unit[] = ['days', 'weeks', 'months', 'years', 'workdays'];

/** Add or subtract an amount. Months and years clamp to the month's last day (31 Jan + 1 month = 28/29 Feb). */
/** Largest amount Add or subtract accepts; work-day counting steps one day at a time. */
export const MAX_AMOUNT = 100_000;

export function addToDate(
  T: TemporalApi,
  start: string,
  amount: number,
  unit: Unit,
): Temporal.PlainDate | null {
  let date: Temporal.PlainDate;
  try {
    date = T.PlainDate.from(start, { overflow: 'reject' });
  } catch {
    return null;
  }
  if (!Number.isInteger(amount) || Math.abs(amount) > MAX_AMOUNT) return null;
  try {
    if (unit !== 'workdays') return date.add({ [unit]: amount }, { overflow: 'constrain' });
    const step = amount < 0 ? -1 : 1;
    let left = Math.abs(amount);
    while (left > 0) {
      date = date.add({ days: step });
      if (isWeekday(date)) left -= 1;
    }
    return date;
  } catch {
    return null;
  }
}
