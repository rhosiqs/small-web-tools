import { describe, expect, it } from 'vitest';
import { formatNumber, fromRoman, ParseError, parseNumber, plainNumber, toRoman } from './bases';

describe('number bases', () => {
  it('formats 2026 like the design', () => {
    const n = parseNumber('dec', '2026');
    expect(formatNumber('bin', n)).toBe('0111 1110 1010');
    expect(formatNumber('oct', n)).toBe('3752');
    expect(formatNumber('dec', n)).toBe('2,026');
    expect(formatNumber('hex', n)).toBe('7EA');
    expect(formatNumber('b60', n)).toBe('33:46');
    expect(formatNumber('roman', n)).toBe('MMXXVI');
  });

  it('ignores separators and prefixes', () => {
    expect(parseNumber('dec', '1,000_000 ')).toBe(1_000_000n);
    expect(parseNumber('hex', '0xFF')).toBe(255n);
    expect(parseNumber('hex', '#ff')).toBe(255n);
    expect(parseNumber('bin', '0b1010 1010')).toBe(170n);
    expect(parseNumber('b60', '1:00:00')).toBe(3600n);
  });

  it('handles big and negative numbers exactly', () => {
    const big = parseNumber('dec', '123456789012345678901234567890');
    expect(parseNumber('hex', plainNumber('hex', big))).toBe(big);
    expect(formatNumber('hex', -255n)).toBe('-FF');
    expect(formatNumber('roman', -1n)).toBeNull();
  });

  it('rejects invalid digits', () => {
    expect(() => parseNumber('bin', '102')).toThrow(ParseError);
    expect(() => parseNumber('oct', '8')).toThrow(ParseError);
    expect(() => parseNumber('b60', '1:60')).toThrow(ParseError);
    expect(() => parseNumber('dec', '')).toThrow(ParseError);
  });

  it('converts Roman numerals both ways', () => {
    expect(toRoman(3999n)).toBe('MMMCMXCIX');
    expect(toRoman(4000n)).toBeNull();
    expect(toRoman(0n)).toBeNull();
    expect(fromRoman('mcmxciv')).toBe(1994n);
    expect(() => fromRoman('IIII')).toThrow(ParseError);
    expect(() => fromRoman('IC')).toThrow(ParseError);
  });
});
