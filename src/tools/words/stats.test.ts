import { describe, expect, it } from 'vitest';
import { durationSeconds, textStats } from './stats';

describe('word counter', () => {
  it('counts the design sample', () => {
    const sample =
      'Small Web Tools is a set of little helpers that run in your browser. Paste a paragraph here and the counts update as you type.\n\n中文也算：每個漢字算一個字，英文以空格分詞。Emoji like 👍🏽 count as one character.';
    const stats = textStats(sample);
    expect(stats.cjk).toBe(19);
    expect(stats.words).toBe(25 + 6 + 19);
    expect(stats.paragraphs).toBe(2);
    expect(stats.lines).toBe(3);
    expect(stats.sentences).toBe(4);
  });

  it('counts emoji and combining marks as one character', () => {
    expect(textStats('👍🏽').characters).toBe(1);
    expect(textStats('é').characters).toBe(1);
    expect(textStats('a b').noSpaces).toBe(2);
  });

  it('handles empty text', () => {
    expect(textStats('')).toMatchObject({ words: 0, characters: 0, sentences: 0, paragraphs: 0, lines: 0 });
  });

  it('keeps contractions and hyphenated words whole', () => {
    expect(textStats("don't well-known").words).toBe(2);
  });

  it('finds top words', () => {
    expect(textStats('apple banana apple Apple the the the').topWords[0]).toEqual({
      word: 'apple',
      count: 3,
    });
  });

  it('estimates durations', () => {
    expect(durationSeconds(0, 238)).toBe(0);
    expect(durationSeconds(238, 238)).toBe(60);
    expect(durationSeconds(1, 238)).toBe(1);
  });
});
