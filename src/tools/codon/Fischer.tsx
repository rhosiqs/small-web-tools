import type { Amino } from './aminoAcids';
import { ALPHA, type Atom, item, STRUCTURES } from './structures';

const HALF_HEIGHT = 9;
const H_BELOW = 16;

/** Advance of one character of the 14-unit monospace label font. */
const CHAR = 8.4;
const PAD = 2;

/** How far a label reaches left and right of its element, which sits on the atom's position. */
function reach(label: string) {
  const before = label.search(/[CNOS]/);
  const element = Math.max(before, 0);
  return {
    left: (element + 0.5) * CHAR + PAD,
    right: (label.length - element - 0.5) * CHAR + PAD,
  };
}

/** Where to centre a label so that its element lands on `x`. */
function labelX(label: string, x: number) {
  const { left, right } = reach(label);
  return round(x + (right - left) / 2);
}

/** Fraction of the bond vector hidden under an atom's label. */
function trim(atom: Atom, dx: number, dy: number) {
  if (!atom.label) return 0;
  const { left, right } = reach(atom.label);
  const w = (dx < 0 ? left : right) / Math.abs(dx || 1e-9);
  const h = HALF_HEIGHT / Math.abs(dy || 1e-9);
  return Math.min(w, h);
}

function segment(a: Atom, b: Atom) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const ta = trim(a, dx, dy);
  const tb = trim(b, -dx, -dy);
  return { x1: a.x + dx * ta, y1: a.y + dy * ta, x2: b.x - dx * tb, y2: b.y - dy * tb };
}

const round = (n: number) => Math.round(n * 10) / 10;

function line(s: { x1: number; y1: number; x2: number; y2: number }) {
  return `M${round(s.x1)} ${round(s.y1)}L${round(s.x2)} ${round(s.y2)}`;
}

/**
 * Fischer projection of an L-amino acid: carboxylate up, amino group left, hydrogen right, side
 * chain down, drawn as a full skeletal structure (rings with their double bonds and heteroatoms).
 * `--u`, set by the parent, is the CSS length of one drawing unit, so every structure keeps one scale.
 */
export function Fischer({ amino, label }: { amino: Amino; label: string }) {
  const { atoms, bonds, rings } = STRUCTURES[amino];
  const paths: string[] = [];
  for (const [from, to, order, ring] of bonds) {
    const a = item(atoms, from);
    const b = item(atoms, to);
    const s = segment(a, b);
    if (order !== 2) {
      paths.push(line(s));
      continue;
    }
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    let nx = -(s.y2 - s.y1) / len;
    let ny = (s.x2 - s.x1) / len;
    if (ring === undefined) {
      const o = 2.4;
      paths.push(
        line({ x1: s.x1 + nx * o, y1: s.y1 + ny * o, x2: s.x2 + nx * o, y2: s.y2 + ny * o }),
        line({ x1: s.x1 - nx * o, y1: s.y1 - ny * o, x2: s.x2 - nx * o, y2: s.y2 - ny * o }),
      );
      continue;
    }
    const [cx, cy] = item(rings, ring);
    if ((cx - (s.x1 + s.x2) / 2) * nx + (cy - (s.y1 + s.y2) / 2) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const o = 4;
    const ux = (s.x2 - s.x1) / len;
    const uy = (s.y2 - s.y1) / len;
    const cut1 = a.label ? 0 : 3.5;
    const cut2 = b.label ? 0 : 3.5;
    paths.push(
      line(s),
      line({
        x1: s.x1 + nx * o + ux * cut1,
        y1: s.y1 + ny * o + uy * cut1,
        x2: s.x2 + nx * o - ux * cut2,
        y2: s.y2 + ny * o - uy * cut2,
      }),
    );
  }
  const side = atoms.slice(2);
  let minX = 0;
  let maxX = 160;
  let maxY = 0;
  for (const atom of side) {
    const { left, right } = atom.label ? reach(atom.label) : { left: PAD, right: PAD };
    minX = Math.min(minX, atom.x - left - 6);
    maxX = Math.max(maxX, atom.x + right + 6);
    maxY = Math.max(maxY, atom.y + (atom.h ? H_BELOW : 0));
  }
  const width = maxX - minX;
  const height = maxY + 20;
  const amine = item(atoms, 1);
  return (
    <svg
      viewBox={`${minX} 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      className="shrink-0 rounded-[10px] bg-sf"
      style={{ width: `calc(${round(width)} * var(--u))`, height: `calc(${round(height)} * var(--u))` }}
    >
      <g stroke="var(--mu)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d={`M${ALPHA.x} 27v14M58 ${ALPHA.y}h12M90 ${ALPHA.y}h24`} />
        <path d={paths.join('')} />
      </g>
      <g
        fontFamily="JetBrains Mono Variable, monospace"
        fontSize="14"
        fill="var(--tx)"
        textAnchor="middle"
        dominantBaseline="central"
      >
        <text x={labelX('COO⁻', ALPHA.x)} y={16}>
          COO⁻
        </text>
        <text x={labelX(amine.label ?? '', amine.x)} y={amine.y}>
          {amine.label}
        </text>
        <text x={124} y={ALPHA.y}>
          H
        </text>
        <text x={ALPHA.x} y={ALPHA.y} fontWeight="700" fill="var(--ac)">
          C
        </text>
        {side.map((atom, index) =>
          atom.label ? (
            <g key={index}>
              <text x={labelX(atom.label, atom.x)} y={round(atom.y)}>
                {atom.label}
              </text>
              {atom.h && (
                <text x={round(atom.x)} y={round(atom.y + H_BELOW)}>
                  H
                </text>
              )}
            </g>
          ) : null,
        )}
      </g>
    </svg>
  );
}
