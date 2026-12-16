import { describe, expect, it } from 'vitest';
import { encodeInputLooksLikeNumber, numberInputLooksLikeBytes, numberInputLooksLikeText } from './hexHints';

describe('hex hints', () => {
  it('spots text typed into Number Converter', () => {
    expect(numberInputLooksLikeText('Hello', 'dec', true)).toBe(true);
    expect(numberInputLooksLikeText('hello', 'hex', true)).toBe(true);
    expect(numberInputLooksLikeText('102', 'bin', true)).toBe(false);
    expect(numberInputLooksLikeText('0x1F', 'dec', true)).toBe(false);
    expect(numberInputLooksLikeText('Hello', 'dec', false)).toBe(false);
    expect(numberInputLooksLikeText('MMXX', 'roman', true)).toBe(false);
  });
  it('spots text bytes typed into Number Converter', () => {
    expect(numberInputLooksLikeBytes('48 65 6C 6C 6F', 'hex')).toBe(true);
    expect(numberInputLooksLikeBytes('48 65', 'hex')).toBe(false);
    expect(numberInputLooksLikeBytes('48 65 6C', 'dec')).toBe(false);
  });
  it('spots a number typed into Encode / Decode', () => {
    expect(encodeInputLooksLikeNumber('255', 'encode')).toBe(true);
    expect(encodeInputLooksLikeNumber('Hi 255', 'encode')).toBe(false);
    expect(encodeInputLooksLikeNumber('0xFF', 'decode')).toBe(true);
    expect(encodeInputLooksLikeNumber('FFF', 'decode')).toBe(true);
    expect(encodeInputLooksLikeNumber('48 69', 'decode')).toBe(false);
    expect(encodeInputLooksLikeNumber('4869', 'decode')).toBe(false);
  });
});
