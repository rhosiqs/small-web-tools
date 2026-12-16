import { describe, expect, it } from 'vitest';
import { AMINOS, type Amino } from './aminoAcids';
import { item, STRUCTURES } from './structures';

const SUB: Record<string, number> = { '₂': 2, '₃': 3 };

/** Side-chain formula from the drawing: labels plus implicit hydrogens on bare ring carbons. */
function formula(amino: Amino) {
  const { atoms, bonds } = STRUCTURES[amino];
  const counts = { C: 0, H: 0, N: 0, O: 0, S: 0 };
  atoms.forEach((atom, index) => {
    if (index < 2) return;
    if (!atom.label) {
      const valence = bonds
        .filter(([a, b]) => a === index || b === index)
        .reduce((sum, bond) => sum + (bond[2] ?? 1), 0);
      counts.C += 1;
      counts.H += 4 - valence;
      return;
    }
    for (const [, element, sub] of atom.label.matchAll(/([CHNOS])([₂₃]?)/g)) {
      counts[element as keyof typeof counts] += sub ? (SUB[sub] ?? 1) : 1;
    }
    if (atom.h) counts.H += 1;
  });
  return counts;
}

// Side chains (R groups) at pH 7, hydrogens included. Proline's ring closes on the alpha nitrogen.
const EXPECTED: Record<Amino, string> = {
  Gly: 'H1',
  Ala: 'C1H3',
  Val: 'C3H7',
  Leu: 'C4H9',
  Ile: 'C4H9',
  Met: 'C3H7S1',
  Phe: 'C7H7',
  Trp: 'C9H8N1',
  Pro: 'C3H6',
  Ser: 'C1H3O1',
  Thr: 'C2H5O1',
  Cys: 'C1H3S1',
  Tyr: 'C7H7O1',
  Asn: 'C2H4N1O1',
  Gln: 'C3H6N1O1',
  Lys: 'C4H11N1',
  Arg: 'C4H11N3',
  His: 'C4H5N2',
  Asp: 'C2H2O2',
  Glu: 'C3H4O2',
};

describe('Fischer structures', () => {
  it.each(AMINOS)('%s draws the right side-chain formula', (amino) => {
    const counts = formula(amino);
    const text = Object.entries(counts)
      .filter(([, n]) => n > 0)
      .map(([element, n]) => `${element}${n}`)
      .join('');
    expect(text).toBe(EXPECTED[amino]);
  });

  it('never uses condensed groups or ring names', () => {
    for (const amino of AMINOS) {
      for (const atom of STRUCTURES[amino].atoms.slice(2)) {
        if (atom.label !== undefined) expect(atom.label).toMatch(/^(H|[CNOS]H?[₂₃]?[⁺⁻]?)$/);
      }
    }
  });

  it('bonds only existing atoms and keeps ring bonds a sensible length', () => {
    for (const amino of AMINOS) {
      const { atoms, bonds } = STRUCTURES[amino];
      for (const [a, b] of bonds) {
        const p = item(atoms, a);
        const q = item(atoms, b);
        const length = Math.hypot(p.x - q.x, p.y - q.y);
        expect(length).toBeGreaterThan(15);
        expect(length).toBeLessThan(50);
      }
    }
  });
});
