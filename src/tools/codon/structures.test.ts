import { describe, expect, it } from 'vitest';
import { AMINOS, type Amino } from './aminoAcids';
import { item, STRUCTURES } from './structures';

const SUB: Record<string, number> = { '₂': 2, '₃': 3 };

/** Neighbours of every atom, the backbone N–Cα bond included. */
function neighbours(amino: Amino): number[][] {
  const { atoms, bonds } = STRUCTURES[amino];
  const list = atoms.map((): number[] => []);
  for (const [a, b] of [[0, 1] as const, ...bonds]) {
    item(list, a).push(b);
    item(list, b).push(a);
  }
  return list;
}

/** Every five- and six-membered ring, as atom indices in order. */
function ringsOf(amino: Amino): number[][] {
  const near = neighbours(amino);
  const found = new Map<string, number[]>();
  const walk = (path: number[]) => {
    for (const next of item(near, item(path, path.length - 1))) {
      if (next === path[0] && path.length >= 3) found.set([...path].sort((p, q) => p - q).join(), path);
      else if (!path.includes(next) && path.length < 6) walk([...path, next]);
    }
  };
  near.forEach((_, start) => {
    walk([start]);
  });
  return [...found.values()];
}

/** Angle p–c–q in degrees. */
function angle(amino: Amino, p: number, c: number, q: number) {
  const { atoms } = STRUCTURES[amino];
  const direction = (n: number) =>
    Math.atan2(item(atoms, n).y - item(atoms, c).y, item(atoms, n).x - item(atoms, c).x);
  const turn = Math.abs(((direction(p) - direction(q)) * 180) / Math.PI);
  return Math.min(turn, 360 - turn);
}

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

  it('draws every ring as a regular polygon', () => {
    const sizes: Partial<Record<Amino, number[]>> = {};
    for (const amino of AMINOS) {
      const { atoms } = STRUCTURES[amino];
      const rings = ringsOf(amino);
      if (rings.length) sizes[amino] = rings.map((ring) => ring.length).sort();
      for (const ring of rings) {
        const n = ring.length;
        const sides = ring.map((atom, i) => {
          const p = item(atoms, atom);
          const q = item(atoms, item(ring, (i + 1) % n));
          return Math.hypot(p.x - q.x, p.y - q.y);
        });
        ring.forEach((atom, i) => {
          const corner = angle(amino, item(ring, (i + n - 1) % n), atom, item(ring, (i + 1) % n));
          expect(corner, `${amino} ring angle`).toBeCloseTo(180 - 360 / n, 3);
          expect(item(sides, i), `${amino} ring side`).toBeCloseTo(item(sides, 0), 3);
        });
      }
    }
    expect(sizes).toEqual({ Phe: [6], Tyr: [6], Trp: [5, 6], His: [5], Pro: [5] });
  });

  it('spreads every fork outside a ring by 120°, except the Fischer centres of Ile and Thr', () => {
    const forks: Amino[] = [];
    for (const amino of AMINOS) {
      const inRing = new Set(ringsOf(amino).flat());
      neighbours(amino).forEach((near, atom) => {
        if (atom === 0 || inRing.has(atom) || near.length !== 3 || amino === 'Ile' || amino === 'Thr') return;
        forks.push(amino);
        const [p, q, r] = near as [number, number, number];
        for (const [from, to] of [
          [p, q],
          [q, r],
          [p, r],
        ] as const) {
          expect(angle(amino, from, atom, to), amino).toBeCloseTo(120, 3);
        }
      });
    }
    expect(forks.sort()).toEqual(['Arg', 'Asn', 'Asp', 'Gln', 'Glu', 'Leu', 'Val']);
  });

  it('puts the beta substituent on the side that makes L-isoleucine (3S) and L-threonine (3R)', () => {
    const beta = (amino: Amino, substituent: string) => {
      const { atoms } = STRUCTURES[amino];
      const branch = atoms.find((atom, i) => i > 2 && atom.y === item(atoms, 2).y);
      expect(branch?.label).toBe(substituent);
      return (branch?.x ?? 0) - item(atoms, 2).x;
    };
    expect(beta('Ile', 'H₃C')).toBeLessThan(0);
    expect(beta('Thr', 'OH')).toBeGreaterThan(0);
  });

  it('never uses condensed groups or ring names', () => {
    for (const amino of AMINOS) {
      for (const atom of STRUCTURES[amino].atoms.slice(2)) {
        if (atom.label !== undefined) expect(atom.label).toMatch(/^(H|[CNOS]H?[₂₃]?[⁺⁻]?|H[₂₃]?[CN]|⁻O)$/);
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
