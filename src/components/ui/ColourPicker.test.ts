import { describe, expect, it } from 'vitest';
import { hexToHsv, hsvToHex, normaliseHex } from './ColourPicker';

describe('colour picker maths', () => {
  it('normalises hex input', () => {
    expect(normaliseHex('c2410c')).toBe('#C2410C');
    expect(normaliseHex('#abc')).toBe('#AABBCC');
    expect(normaliseHex('#12345')).toBeNull();
  });
  it('round-trips through HSV', () => {
    for (const hex of ['#C2410C', '#000000', '#FFFFFF', '#3E63DD', '#30A46C', '#808080']) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
    expect(hexToHsv('#FF0000')).toEqual({ h: 0, s: 1, v: 1 });
  });
});
