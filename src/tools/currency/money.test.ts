import { describe, expect, it } from 'vitest';
import { crossRate, decimalsFor, formatMoney, parseAmount, parseRate, rateText } from './money';

describe('money helpers', () => {
  it('parses amounts with separators', () => {
    expect(parseAmount('1,250')).toBe(1250);
    expect(parseAmount(' 1 250.5 ')).toBe(1250.5);
    expect(parseAmount('.5')).toBe(0.5);
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('')).toBeNull();
    expect(parseRate('0')).toBeNull();
  });
  it('formats with the currency minor units', () => {
    expect(decimalsFor('JPY')).toBe(0);
    expect(decimalsFor('TWD')).toBe(2);
    expect(formatMoney(40500, 'TWD', 'en')).toBe('40,500.00');
    expect(formatMoney(1234.5, 'JPY', 'en')).toBe('1,235');
  });
  it('derives cross rates from a USD base', () => {
    const rates = { rates: { USD: 1, TWD: 32.4, JPY: 152.8 } } as never;
    expect(crossRate(rates, 'USD', 'TWD')).toBeCloseTo(32.4);
    expect(rateText(crossRate(rates, 'TWD', 'JPY')!)).toBe('4.716');
  });
});
