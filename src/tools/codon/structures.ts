import { AMINOS, type Amino } from './aminoAcids';

/**
 * Skeletal side chains for the Fischer projections, as charged at pH 7. Every atom that is not a
 * ring carbon is written out; ring carbons are bare vertices, as in a skeletal formula. Atom 0 is
 * the alpha carbon and atom 1 the alpha nitrogen (proline bonds back to it).
 */
export interface Atom {
  x: number;
  y: number;
  /** Element text with its hydrogens, such as CH₂ or O⁻. Omitted for a ring carbon. */
  label?: string;
  /** One hydrogen written beside a ring nitrogen, so the nitrogen stays on the vertex. */
  h?: 'below';
}

/** [from, to] single; [from, to, 2] double; [from, to, 2, ring] double drawn inside that ring. */
export type Bond =
  readonly [number, number] | readonly [number, number, 2] | readonly [number, number, 2, number];

export interface Structure {
  atoms: Atom[];
  bonds: Bond[];
  /** Ring centres, used to draw the inner line of a ring double bond. */
  rings: [number, number][];
}

export const ALPHA = { x: 80, y: 52 };
export const AMINO_N = { x: 36, y: 52 };
const STEP = 30;

type Point = [number, number];
type Five = [number, number, number, number, number];
type Six = [number, number, number, number, number, number];

/** Index into a list that is known to be long enough. */
export function item<T>(list: readonly T[], index: number): T {
  const value = list[index];
  if (value === undefined) throw new RangeError(`No item ${index}`);
  return value;
}

/** Regular polygon with a vertex straight above the centre. */
function polygon(cx: number, cy: number, r: number, sides: number): Point[] {
  return Array.from({ length: sides }, (_, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / sides;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  });
}

/** Hexagon sharing edge p–q, on the side away from `away`. Returns the four new vertices, q side first. */
function fusedHexagon(p: Point, q: Point, away: Point): { points: Point[]; centre: Point } {
  const mx = (p[0] + q[0]) / 2;
  const my = (p[1] + q[1]) / 2;
  const ex = q[0] - p[0];
  const ey = q[1] - p[1];
  const side = Math.hypot(ex, ey);
  let nx = -ey / side;
  let ny = ex / side;
  if ((away[0] - mx) * nx + (away[1] - my) * ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  const centre: Point = [mx + (nx * side * Math.sqrt(3)) / 2, my + (ny * side * Math.sqrt(3)) / 2];
  // Rotate q around the centre in 60° steps, in the direction that moves away from p.
  const rotate = (point: Point, angle: number): Point => {
    const dx = point[0] - centre[0];
    const dy = point[1] - centre[1];
    return [
      centre[0] + dx * Math.cos(angle) - dy * Math.sin(angle),
      centre[1] + dx * Math.sin(angle) + dy * Math.cos(angle),
    ];
  };
  const trial = rotate(q, Math.PI / 3);
  const step = Math.hypot(trial[0] - p[0], trial[1] - p[1]) < side / 2 ? -Math.PI / 3 : Math.PI / 3;
  const turn = (point: Point, k: number): Point => rotate(point, step * k);
  return { points: [1, 2, 3, 4].map((k) => turn(q, k)), centre };
}

/** Builds a structure from atoms appended below the alpha carbon. */
class Builder {
  atoms: Atom[] = [
    { ...ALPHA, label: 'C' },
    { ...AMINO_N, label: 'H₃N⁺' },
  ];
  bonds: Bond[] = [];
  rings: [number, number][] = [];

  add(x: number, y: number, label?: string, from?: number, order?: 2): number {
    this.atoms.push(label === undefined ? { x, y } : { x, y, label });
    const index = this.atoms.length - 1;
    if (from !== undefined) this.bonds.push(order ? [from, index, 2] : [from, index]);
    return index;
  }

  /** A straight chain of labelled atoms going down from `from`. */
  at(index: number): Atom {
    return item(this.atoms, index);
  }

  chain(from: number, labels: string[]): number {
    let last = from;
    for (const label of labels) {
      last = this.add(ALPHA.x, this.at(last).y + STEP, label, last);
    }
    return last;
  }

  ring(points: Point[], centre: Point): number[] {
    this.rings.push(centre);
    return points.map(([x, y]) => this.add(x, y));
  }

  ring5(points: Point[], centre: Point): Five {
    const v = this.ring(points, centre);
    return [item(v, 0), item(v, 1), item(v, 2), item(v, 3), item(v, 4)];
  }

  ring6(points: Point[], centre: Point): Six {
    const v = this.ring(points, centre);
    return [item(v, 0), item(v, 1), item(v, 2), item(v, 3), item(v, 4), item(v, 5)];
  }

  label(index: number, label: string, h?: 'below') {
    this.atoms[index] = h ? { ...this.at(index), label, h } : { ...this.at(index), label };
  }

  done(): Structure {
    return { atoms: this.atoms, bonds: this.bonds, rings: this.rings };
  }
}

const HEXAGON = 26;
const PENTAGON = 23;

/** Benzene ring hanging from a CH₂; returns the bottom vertex. */
function benzyl(b: Builder, from: number): number {
  const top = b.at(from).y + 23;
  const centre: Point = [ALPHA.x, top + HEXAGON];
  const v = b.ring6(polygon(centre[0], centre[1], HEXAGON, 6), centre);
  const r = b.rings.length - 1;
  b.bonds.push(
    [from, v[0]],
    [v[0], v[1], 2, r],
    [v[1], v[2]],
    [v[2], v[3], 2, r],
    [v[3], v[4]],
    [v[4], v[5], 2, r],
    [v[5], v[0]],
  );
  return v[3];
}

/** Carboxylate or amide carbon with its oxygen lower right and `other` lower left. */
function carbonyl(b: Builder, from: number, other: string) {
  const c = b.chain(from, ['C']);
  const { x, y } = b.at(c);
  b.add(x + 28, y + 24, 'O', c, 2);
  b.add(x - 28, y + 24, other, c);
}

function build(amino: Amino): Structure {
  const b = new Builder();
  const a = 0;
  switch (amino) {
    case 'Gly':
      b.chain(a, ['H']);
      break;
    case 'Ala':
      b.chain(a, ['CH₃']);
      break;
    case 'Val': {
      const c = b.chain(a, ['CH']);
      b.add(50, 112, 'CH₃', c);
      b.add(110, 112, 'CH₃', c);
      break;
    }
    case 'Leu': {
      const c = b.chain(a, ['CH₂', 'CH']);
      b.add(50, 142, 'CH₃', c);
      b.add(110, 142, 'CH₃', c);
      break;
    }
    case 'Ile': {
      const c = b.chain(a, ['CH']);
      b.add(126, 82, 'CH₃', c);
      b.chain(c, ['CH₂', 'CH₃']);
      break;
    }
    case 'Met':
      b.chain(a, ['CH₂', 'CH₂', 'S', 'CH₃']);
      break;
    case 'Phe':
      benzyl(b, b.chain(a, ['CH₂']));
      break;
    case 'Tyr': {
      const bottom = benzyl(b, b.chain(a, ['CH₂']));
      b.add(ALPHA.x, b.at(bottom).y + 22, 'OH', bottom);
      break;
    }
    case 'Trp': {
      const ch2 = b.chain(a, ['CH₂']);
      const top = b.at(ch2).y + 23;
      const centre: Point = [ALPHA.x, top + PENTAGON];
      // Pyrrole ring: C3 top, C2 upper right, N1 lower right, C7a lower left, C3a upper left.
      const [c3, c2, n1, c7a, c3a] = b.ring5(polygon(centre[0], centre[1], PENTAGON, 5), centre);
      b.label(n1, 'N', 'below');
      const p = b.at(c3a);
      const q = b.at(c7a);
      const hex = fusedHexagon([p.x, p.y], [q.x, q.y], centre);
      // Benzo ring from C7a round to C3a: C7, C6, C5, C4.
      const benzo = b.ring(hex.points, hex.centre);
      const [c7, c6, c5, c4] = [0, 1, 2, 3].map((k) => item(benzo, k)) as [number, number, number, number];
      const five = 0;
      const six = 1;
      b.bonds.push(
        [ch2, c3],
        [c3, c2, 2, five],
        [c2, n1],
        [n1, c7a],
        [c7a, c3a, 2, six],
        [c3a, c3],
        [c7a, c7],
        [c7, c6, 2, six],
        [c6, c5],
        [c5, c4, 2, six],
        [c4, c3a],
      );
      break;
    }
    case 'Pro': {
      const cb = b.add(ALPHA.x, ALPHA.y + 32, 'CH₂', a);
      const cg = b.add(58, 116, 'CH₂', cb);
      const cd = b.add(AMINO_N.x, ALPHA.y + 32, 'CH₂', cg);
      b.bonds.push([cd, 1]);
      break;
    }
    case 'Ser':
      b.chain(a, ['CH₂', 'OH']);
      break;
    case 'Thr': {
      const c = b.chain(a, ['CH']);
      b.add(122, 82, 'OH', c);
      b.chain(c, ['CH₃']);
      break;
    }
    case 'Cys':
      b.chain(a, ['CH₂', 'SH']);
      break;
    case 'Asn':
      carbonyl(b, b.chain(a, ['CH₂']), 'NH₂');
      break;
    case 'Gln':
      carbonyl(b, b.chain(a, ['CH₂', 'CH₂']), 'NH₂');
      break;
    case 'Asp':
      carbonyl(b, b.chain(a, ['CH₂']), 'O⁻');
      break;
    case 'Glu':
      carbonyl(b, b.chain(a, ['CH₂', 'CH₂']), 'O⁻');
      break;
    case 'Lys':
      b.chain(a, ['CH₂', 'CH₂', 'CH₂', 'CH₂', 'NH₃⁺']);
      break;
    case 'Arg': {
      const c = b.chain(a, ['CH₂', 'CH₂', 'CH₂', 'NH', 'C']);
      const { x, y } = b.at(c);
      b.add(x + 28, y + 24, 'NH₂⁺', c, 2);
      b.add(x - 28, y + 24, 'NH₂', c);
      break;
    }
    case 'His': {
      const ch2 = b.chain(a, ['CH₂']);
      const top = b.at(ch2).y + 23;
      const centre: Point = [ALPHA.x, top + PENTAGON];
      // Imidazole (Nε2–H tautomer): Cγ top, Cδ2 upper right, Nε2 lower right, Cε1 lower left, Nδ1 upper left.
      const [cg, cd2, ne2, ce1, nd1] = b.ring5(polygon(centre[0], centre[1], PENTAGON, 5), centre);
      b.label(ne2, 'N', 'below');
      b.label(nd1, 'N');
      b.bonds.push([ch2, cg], [cg, cd2, 2, 0], [cd2, ne2], [ne2, ce1], [ce1, nd1, 2, 0], [nd1, cg]);
      break;
    }
  }
  return b.done();
}

export const STRUCTURES: Readonly<Record<Amino, Structure>> = Object.fromEntries(
  AMINOS.map((amino) => [amino, build(amino)]),
) as Record<Amino, Structure>;
