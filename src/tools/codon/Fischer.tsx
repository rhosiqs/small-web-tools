import type { Amino, SideStep } from './aminoAcids';
import { SIDE_CHAINS } from './aminoAcids';

const STEP = 30;
const CX = 80;
const CY = 52;

function Benzene({ y }: { y: number }) {
  // A flat hexagon centred on the bond line, with the aromatic circle inside.
  const r = 13;
  const points = Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 3) * i + Math.PI / 2;
    return `${CX + r * Math.cos(angle)},${y + r * Math.sin(angle)}`;
  }).join(' ');
  return (
    <g fill="none" stroke="var(--tx)" strokeWidth="1.6">
      <polygon points={points} />
      <circle cx={CX} cy={y} r={7} />
    </g>
  );
}

function stepHeight(step: SideStep) {
  return 'benzene' in step ? STEP + 8 : STEP;
}

/** Fischer projection of an L-amino acid: carboxylate up, amino group left, side chain down. */
export function Fischer({ amino, label }: { amino: Amino; label: string }) {
  const steps = SIDE_CHAINS[amino];
  let y = CY;
  const parts: { step: SideStep; y: number; from: number }[] = [];
  for (const step of steps) {
    const from = y + (parts.length === 0 ? 11 : 'benzene' in (parts.at(-1)?.step ?? {}) ? 14 : 9);
    y += stepHeight(step);
    parts.push({ step, y, from });
  }
  const height = y + 22;
  const pro = amino === 'Pro';
  return (
    <svg
      viewBox={`0 0 160 ${height}`}
      width={128}
      height={(128 / 160) * height}
      role="img"
      aria-label={label}
      className="shrink-0 rounded-[10px] bg-sf"
    >
      <g
        fontFamily="JetBrains Mono Variable, monospace"
        fontSize="14"
        fill="var(--tx)"
        textAnchor="middle"
        dominantBaseline="central"
      >
        <text x={CX} y={16}>
          COO⁻
        </text>
        <text x={36} y={CY}>
          {pro ? 'H₂N⁺' : 'H₃N⁺'}
        </text>
        <text x={124} y={CY}>
          H
        </text>
        <text x={CX} y={CY} fontWeight="700" fill="var(--ac)">
          C
        </text>
        {parts.map(({ step, y: at }, index) =>
          'text' in step ? (
            <text key={index} x={CX} y={at}>
              {step.text}
            </text>
          ) : 'ring' in step ? (
            <text key={index} x={CX} y={at} fontSize="12" fontFamily="Inter Variable, sans-serif">
              {step.ring}
            </text>
          ) : (
            <Benzene key={index} y={at} />
          ),
        )}
      </g>
      <g stroke="var(--mu)" strokeWidth="2" strokeLinecap="round" fill="none">
        <path d={`M${CX} 27v14M58 ${CY}h12M90 ${CY}h24`} />
        {parts.map(({ y: at, from, step }, index) => {
          const end = at - ('benzene' in step ? 14 : 9);
          return <path key={index} d={`M${CX} ${from}V${end}`} />;
        })}
        {pro && <path d={`M${CX - 24} ${y}H36V${CY + 10}`} />}
      </g>
    </svg>
  );
}
