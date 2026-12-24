import { describe, expect, it } from 'vitest';
import { facesForText, inRange, isSplit } from './pickFaces';

const face = (name: string, unicodeRange?: string, weight = '200 900', style = 'normal') => ({
  weight,
  style,
  format: 'woff2',
  url: name === 'data:' ? name : `https://x.test/${name}.woff2`,
  unicodeRange,
});
const names = (picked: ReturnType<typeof facesForText>) =>
  picked.faces.map((f) => f.url.replace(/^.*\/|\.woff2$/g, ''));

describe('choosing the font files a text needs', () => {
  // Like Chiron GoRound TC: over a hundred files, rare characters first and Latin last.
  const rare = Array.from({ length: 110 }, (_, i) => face(`rare${i}`, `U+${(0x3400 + i).toString(16)}`));
  const sliced = [...rare, face('han', 'U+5B57, U+578B'), face('early', 'U+20-7E'), face('latin', 'U+??')];

  it('reads single, ranged and wildcard unicode ranges', () => {
    expect(inRange(undefined, 0x5b57)).toBe(true);
    expect(inRange('U+131, U+152-153', 0x152)).toBe(true);
    expect(inRange('U+131, U+152-153', 0x154)).toBe(false);
    expect(inRange('u+4??', 0x4ff)).toBe(true);
    expect(inRange('U+4??', 0x500)).toBe(false);
  });
  it('finds the right file however late it is declared', () => {
    expect(names(facesForText(sliced, 'Small tools, big help 123', 400))).toEqual(['latin']);
    expect(names(facesForText(sliced, 'A 字型', 400))).toEqual(['latin', 'han']);
  });
  it('says when the font has no file for a character', () => {
    expect(facesForText(sliced, 'A字', 400).missing).toBe(false);
    expect(facesForText(sliced, 'Aह', 400).missing).toBe(true);
    expect(facesForText([face('any')], 'ह', 400).missing).toBe(false);
  });
  it('prefers upright files of the nearest weight', () => {
    const family = [
      face('light', undefined, '300'),
      face('italic', undefined, '400', 'italic'),
      face('regular', undefined, 'normal'),
      face('bold', undefined, 'bold'),
      face('data:', undefined, '400'),
    ];
    expect(names(facesForText(family, 'a', 400))).toEqual(['regular']);
    expect(names(facesForText(family, 'a', 700))).toEqual(['bold']);
    expect(names(facesForText([family[1]!], 'a', 400))).toEqual(['italic']);
    expect(facesForText([face('data:')], 'a', 400).faces).toEqual([]);
  });
  it('tells split files from separate weights', () => {
    expect(isSplit(sliced)).toBe(true);
    expect(isSplit([face('a', 'U+??', '400'), face('b', 'U+??', '700')])).toBe(false);
    expect(isSplit([face('a'), face('b')])).toBe(false);
  });
});
