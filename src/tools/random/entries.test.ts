import { describe, expect, it } from 'vitest';
import {
  groupsAsText,
  parseEntries,
  rotationFor,
  sortEntries,
  splitIntoGroups,
  wheelLabel,
  widthInEms,
} from './entries';

describe('random picker helpers', () => {
  it('parses entries one per line', () => {
    expect(parseEntries(' Amy \n\nBen\r\n 陳小華 ')).toEqual(['Amy', 'Ben', '陳小華']);
  });
  it('splits evenly', () => {
    expect(splitIntoGroups([1, 2, 3, 4, 5], 2)).toEqual([
      [1, 3, 5],
      [2, 4],
    ]);
    expect(splitIntoGroups([1, 2], 0)).toEqual([[1, 2]]);
  });
  it('copies entries without numbers, and titles only between groups', () => {
    const title = (n: number) => `Group ${n}`;
    expect(groupsAsText([['Ben', 'Amy']], title)).toBe('Ben\nAmy');
    expect(groupsAsText([['Ben', 'Amy'], ['Ella']], title)).toBe('Group 1\nBen\nAmy\n\nGroup 2\nElla');
    expect(groupsAsText([[]], title)).toBe('');
  });
  it('lands the chosen segment under the pointer', () => {
    const rotation = rotationFor(100, 2, 8);
    // segment 2 spans 90°–135° clockwise from the top; its middle (112.5°) must end at 0°.
    expect((rotation + 112.5) % 360).toBeCloseTo(0);
    expect(rotation).toBeGreaterThan(100 + 360 * 5);
  });
  it('sorts naturally', () => {
    expect(sortEntries(['item 10', 'Item 2', 'apple'], 'en')).toEqual(['apple', 'Item 2', 'item 10']);
  });
  it('estimates how wide an entry is', () => {
    expect(widthInEms('Ben')).toBeCloseTo(2.07);
    expect(widthInEms('WWW')).toBeGreaterThan(widthInEms('Ill'));
    expect(widthInEms('陳小華！')).toBe(4);
    // One picture made of several code points counts once.
    expect(widthInEms('👨‍👩‍👧')).toBeCloseTo(1.4);
    expect(widthInEms('')).toBeGreaterThan(0);
  });
  it('makes a wheel label as large as its slice allows', () => {
    // A lone emoji among 23 slices used to get 7 units, less than half of what fits.
    expect(wheelLabel('🤹', 23).size).toBeGreaterThan(14);
    expect(wheelLabel('🎁禮券！！', 23).size).toBeGreaterThan(9);
    for (const total of [1, 2, 3, 8, 16, 17, 23, 40])
      for (const entry of [
        '🤹',
        'Amy',
        '禮券！！',
        'Christopher',
        '一二三四五六七八九十',
        'x'.repeat(5000),
      ]) {
        const { text, size, radius } = wheelLabel(entry, total);
        const half = (widthInEms(text) * size) / 2;
        expect(size).toBeGreaterThanOrEqual(7);
        // Between the hub and the rim, and no higher than the slice is wide at the inner end.
        expect(radius - half).toBeGreaterThanOrEqual(19.99);
        expect(radius + half).toBeLessThanOrEqual(98.01);
        if (total > 2)
          expect(size).toBeLessThanOrEqual(2 * (radius - half) * Math.tan(Math.PI / total) + 0.01);
      }
  });
  it('shortens a wheel label only when it must', () => {
    expect(wheelLabel('一二三四五六七八九十', 8).text).toBe('一二三四五六七八九十');
    expect(wheelLabel('一二三四五六七八九十甲', 8).text).toBe('一二三四五六七八九…');
    expect(wheelLabel('一二三四五六七八九十', 40).text).toMatch(/^一二三四.*…$/);
    // Cutting off the number would make these all look the same.
    expect(wheelLabel('Student 10', 40).text).toBe('Student 10');
    // A picture made of several code points is never cut in half.
    expect(wheelLabel('👨‍👩‍👧'.repeat(11), 8).text).toMatch(/^(👨‍👩‍👧)+…$/u);
  });
});
