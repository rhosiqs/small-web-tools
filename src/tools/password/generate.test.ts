import { describe, expect, it } from 'vitest';
import { randomInt, shuffle } from '@/lib/random';
import {
  DEFAULT_SETTINGS,
  entropyBits,
  generate,
  humanDuration,
  isSettings,
  levelFromBits,
  poolFor,
  type Settings,
} from './generate';

describe('randomInt', () => {
  it('stays in range and rejects biased values', () => {
    const values = [0xffffffff, 7];
    let i = 0;
    const source = (array: Uint32Array<ArrayBuffer>) => {
      array[0] = values[i++]!;
      return array;
    };
    // 0xffffffff is above the unbiased limit for max=10, so it is skipped and 7 is used.
    expect(randomInt(10, source)).toBe(7);
    for (let n = 0; n < 200; n += 1) expect(randomInt(3)).toBeLessThan(3);
    expect(shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('generate', () => {
  it('uses every chosen character set and honours length', () => {
    for (let n = 0; n < 50; n += 1) {
      const value = generate({ ...DEFAULT_SETTINGS, length: 8 });
      expect(value).toHaveLength(8);
      expect(value).toMatch(/[A-Z]/);
      expect(value).toMatch(/[a-z]/);
      expect(value).toMatch(/[0-9]/);
      expect(value).toMatch(/[^A-Za-z0-9]/);
      expect(value).not.toMatch(/[0O1lI]/);
    }
  });

  it('builds passphrases and PINs', () => {
    const words: Settings = { ...DEFAULT_SETTINGS, kind: 'words', length: 4, separator: '.' };
    const phrase = generate(words, ['alpha', 'beta']);
    expect(phrase.split('.')).toHaveLength(5);
    expect(phrase).toMatch(/^(Alpha|Beta)\./);
    expect(generate({ ...DEFAULT_SETTINGS, kind: 'pin', length: 6 })).toMatch(/^\d{6}$/);
  });

  it('computes generator entropy', () => {
    expect(poolFor('digits', true)).toBe('23456789');
    expect(Math.round(entropyBits({ ...DEFAULT_SETTINGS, kind: 'pin', length: 6 }))).toBe(20);
    expect(Math.round(entropyBits({ ...DEFAULT_SETTINGS, kind: 'words', length: 5, addNumber: false }))).toBe(
      65,
    );
    expect(levelFromBits(39)).toBe(0);
    expect(levelFromBits(80)).toBe(3);
  });
});

describe('helpers', () => {
  it('formats durations', () => {
    expect(humanDuration(0.2)).toEqual({ unit: 'instant' });
    expect(humanDuration(7200)).toEqual({ unit: 'hours', count: 2 });
    expect(humanDuration(1e30)).toEqual({ unit: 'centuries' });
  });
  it('validates stored settings', () => {
    expect(isSettings(DEFAULT_SETTINGS)).toBe(true);
    expect(isSettings({ ...DEFAULT_SETTINGS, kind: 'x' })).toBe(false);
  });
});
