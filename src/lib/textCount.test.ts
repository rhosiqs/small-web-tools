import { describe, expect, it } from 'vitest';
import { countCharacters, countLines, countWords, graphemes } from './textCount';

describe('text counts', () => {
  it('counts each Chinese character and each English word as one word', () => {
    expect(countWords('今天去 Taipei 101，很好玩')).toBe(3 + 2 + 3);
    expect(countWords("don't well-known")).toBe(2);
    expect(countWords('## **Bold** text\n\n---')).toBe(2);
    expect(countWords('')).toBe(0);
  });

  it('gives the same character count with and without the segmenter', () => {
    const plain = '# Title\n\n第一段：「中文」與 English（全形）。\n\t- item…';
    expect(countCharacters(plain)).toBe(graphemes(plain).length);
    expect(countCharacters('👍🏽 e\u0301')).toBe(3);
    expect(countCharacters('a\r\nb')).toBe(3);
  });

  it('counts lines as an editor does', () => {
    expect(countLines('')).toBe(0);
    expect(countLines('one')).toBe(1);
    expect(countLines('one\r\ntwo\n')).toBe(3);
  });
});
