import { describe, expect, it } from 'vitest';
import { aminoFor, CODON_TABLE, codonsFor } from './geneticCode';

describe('standard genetic code', () => {
  it('has 64 codons, 20 amino acids and 3 stops', () => {
    expect(Object.keys(CODON_TABLE)).toHaveLength(64);
    const values = new Set(Object.values(CODON_TABLE));
    expect(values.size).toBe(21);
    expect(codonsFor('Stop').sort()).toEqual(['UAA', 'UAG', 'UGA']);
  });

  it('matches textbook assignments', () => {
    expect(aminoFor('AUG')).toBe('Met');
    expect(aminoFor('UGG')).toBe('Trp');
    expect(aminoFor('ATG')).toBe('Met');
    expect(aminoFor('GGG')).toBe('Gly');
    expect(aminoFor('AGA')).toBe('Arg');
    expect(aminoFor('UUA')).toBe('Leu');
    expect(codonsFor('Leu')).toHaveLength(6);
    expect(codonsFor('Ser')).toHaveLength(6);
    expect(codonsFor('Arg')).toHaveLength(6);
    expect(codonsFor('Ile')).toHaveLength(3);
  });
});
