import { describe, expect, it } from 'vitest';
import { familyCss, guessKind, heaviest, scriptsOf, similarFonts, weightChips } from './describe';

const face = (weight: string, style = 'normal', unicodeRange?: string) => ({
  weight,
  style,
  format: 'woff2',
  url: 'https://x.test/f.woff2',
  unicodeRange,
});

describe('font descriptions', () => {
  it('suggests similar free fonts', () => {
    expect(similarFonts('Helvetica Neue')).toEqual(['Inter', 'Arimo']);
    expect(similarFonts('Acme Mono')).toEqual(['JetBrains Mono', 'IBM Plex Mono']);
    expect(guessKind('Source Serif Pro')).toBe('serif');
    expect(guessKind('Noto Sans Serif-ish')).toBe('sans');
  });
  it('summarises weights, scripts and CSS', () => {
    expect(weightChips([face('700'), face('400', 'italic'), face('400'), face('200 800')])).toEqual([
      '200–800',
      '400',
      '400 italic',
      '700',
    ]);
    expect(
      scriptsOf([face('400', 'normal', 'U+0000-00FF, U+0131'), face('400', 'normal', 'U+0100-024F')]),
    ).toEqual(['Latin', 'Latin-ext']);
    expect(heaviest([face('400'), face('200 800')])).toBe(800);
    expect(familyCss([{ family: "O'Font", faces: [face('400')], roles: [], hosts: [] }])).toContain(
      "font-family: 'O\\'Font';",
    );
  });
});
