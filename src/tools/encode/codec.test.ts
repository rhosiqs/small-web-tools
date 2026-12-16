import { describe, expect, it } from 'vitest';
import { convert, DecodeError } from './codec';

const roundTrip = (codec: Parameters<typeof convert>[0], text: string, options = {}) =>
  convert(codec, 'decode', convert(codec, 'encode', text, options), options);

describe('codec', () => {
  const samples = ['Hello, 世界! Small tools, big help.', '😀 emoji 👍🏽', 'a+b=c&d/e?f', ''];

  it.each(samples)('round-trips %s through every codec', (text) => {
    expect(roundTrip('base64', text)).toBe(text);
    expect(roundTrip('base64', text, { urlSafe: true })).toBe(text);
    expect(roundTrip('url', text)).toBe(text);
    expect(roundTrip('url', text, { keepReserved: true })).toBe(text);
    expect(roundTrip('unicode', text)).toBe(text);
    expect(roundTrip('unicode', text, { escapeAll: true })).toBe(text);
    expect(roundTrip('unicode', text, { unicodeStyle: 'codepoint' })).toBe(text);
    expect(roundTrip('hex', text)).toBe(text);
    expect(roundTrip('hex', text, { byteBase: 10 })).toBe(text);
  });

  it('encodes Base64 like the standard', () => {
    expect(convert('base64', 'encode', 'Hello')).toBe('SGVsbG8=');
    expect(convert('base64', 'encode', '世界')).toBe('5LiW55WM');
    expect(convert('base64', 'encode', '>>>?', { urlSafe: true })).toBe('Pj4-Pw');
  });

  it('decodes Base64 without padding or with whitespace', () => {
    expect(convert('base64', 'decode', 'SGVsbG8')).toBe('Hello');
    expect(convert('base64', 'decode', 'SGVs\nbG8=')).toBe('Hello');
  });

  it('rejects invalid Base64 and non-UTF-8 bytes', () => {
    expect(() => convert('base64', 'decode', 'SGVsbG8$')).toThrow(DecodeError);
    expect(() => convert('base64', 'decode', '/w==')).toThrow(DecodeError);
  });

  it('handles URL encoding options', () => {
    expect(convert('url', 'encode', 'a b/c?d=1')).toBe('a%20b%2Fc%3Fd%3D1');
    expect(convert('url', 'encode', 'a b/c?d=1', { keepReserved: true })).toBe('a%20b/c?d=1');
    expect(convert('url', 'decode', 'a+b%20c')).toBe('a b c');
    expect(() => convert('url', 'decode', '%E4%B8')).toThrow(DecodeError);
  });

  it('writes Unicode escapes and code points', () => {
    expect(convert('unicode', 'encode', 'A世😀')).toBe('A\\u4E16\\u{1F600}');
    expect(convert('unicode', 'encode', 'A', { escapeAll: true })).toBe('\\u0041');
    expect(convert('unicode', 'encode', 'A世', { unicodeStyle: 'codepoint' })).toBe('U+0041 U+4E16');
    expect(convert('unicode', 'decode', '\\uD83D\\uDE00')).toBe('😀');
    expect(convert('unicode', 'decode', 'U+0048, U+0069')).toBe('Hi');
  });

  it('writes hex and decimal bytes', () => {
    expect(convert('hex', 'encode', 'Hi')).toBe('48 69');
    expect(convert('hex', 'encode', 'Hi', { spaced: false })).toBe('4869');
    expect(convert('hex', 'encode', 'Hi', { byteBase: 10 })).toBe('72 105');
    expect(convert('hex', 'decode', '0x48 0x69')).toBe('Hi');
    expect(() => convert('hex', 'decode', '486')).toThrow(DecodeError);
    expect(() => convert('hex', 'decode', '300', { byteBase: 10 })).toThrow(DecodeError);
  });
});
