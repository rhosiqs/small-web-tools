import type { CurrencyCode, RatesResponse } from '@/shared/api';

/** "1,250.5", "1 250,5" is not supported on purpose: a comma is a thousands separator, a dot the decimal point. */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[,\s_]/g, '');
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export function parseRate(text: string): number | null {
  const value = parseAmount(text);
  return value !== null && value > 0 ? value : null;
}

export function decimalsFor(currency: string): number {
  return (
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

export function formatMoney(value: number, currency: string, locale: string): string {
  const digits = decimalsFor(currency);
  return value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function crossRate(
  data: Pick<RatesResponse, 'rates'>,
  from: CurrencyCode,
  to: CurrencyCode,
): number | null {
  const a = data.rates[from];
  const b = data.rates[to];
  if (!a || !b) return null;
  return b / a;
}

/** Rates keep five significant digits, which is what exchange boards show. */
export const rateText = (rate: number) => String(Number(rate.toPrecision(5)));

export const QUICK_AMOUNTS = [1, 10, 50, 100, 500, 1000, 5000, 10000];
