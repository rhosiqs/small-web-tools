import { describe, expect, it } from 'vitest';
import { AMINOS, groupOf, isCustomGroupList, SIDE_CHAINS } from './aminoAcids';
import { CODON_TABLE } from './geneticCode';

describe('amino acid data', () => {
  it('covers all 20 amino acids in the genetic code', () => {
    const coded = new Set(Object.values(CODON_TABLE).filter((amino) => amino !== 'Stop'));
    expect(new Set(AMINOS)).toEqual(coded);
    for (const amino of AMINOS) expect(SIDE_CHAINS[amino].length).toBeGreaterThan(0);
  });

  it('splits amino acids into the four textbook groups', () => {
    const count = (group: string) => AMINOS.filter((amino) => groupOf(amino) === group).length;
    expect([count('hyd'), count('pol'), count('bas'), count('aci')]).toEqual([9, 6, 3, 2]);
    expect(groupOf('Stop')).toBe('stop');
  });

  it('rejects stored custom groups with unknown amino acids', () => {
    expect(isCustomGroupList([{ id: 'a', name: 'Aromatic', color: 'violet', aminos: ['Phe', 'Trp'] }])).toBe(
      true,
    );
    expect(isCustomGroupList([{ id: 'a', name: 'X', color: 'violet', aminos: ['Xyz'] }])).toBe(false);
    expect(isCustomGroupList('nope')).toBe(false);
  });
});
