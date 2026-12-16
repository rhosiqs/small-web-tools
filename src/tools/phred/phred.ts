export type PhredInput = 'q' | 'p' | 'fastq';
export type Offset = 33 | 64;

export class PhredError extends Error {}

export const errorFromQ = (q: number): number => 10 ** (-q / 10);
export const qFromError = (p: number): number => -10 * Math.log10(p);

export interface QualitySummary {
  q: number;
  /** For a FASTQ string: number of characters and the lowest score. */
  length?: number;
  minQ?: number;
}

/** Reads a score, an error probability or FASTQ quality characters into a Phred score. */
export function readQuality(kind: PhredInput, input: string, offset: Offset): QualitySummary {
  const text = input.trim();
  if (kind === 'q') {
    const q = Number(text.replace(/^q/i, ''));
    if (!text || !Number.isFinite(q) || q < 0 || q > 300) throw new PhredError('q');
    return { q };
  }
  if (kind === 'p') {
    const p = Number(text);
    if (!text || !Number.isFinite(p) || p <= 0 || p > 1) throw new PhredError('p');
    return { q: qFromError(p) };
  }
  const chars = Array.from(text.replace(/\s+/g, ''));
  if (!chars.length) throw new PhredError('fastq');
  const scores = chars.map((char) => {
    const code = char.codePointAt(0)!;
    const q = code - offset;
    if (code < 33 || code > 126 || q < 0) throw new PhredError('fastq');
    return q;
  });
  if (scores.length === 1) return { q: scores[0]! };
  // The mean quality of a read is the score of its mean error probability, not the mean of scores.
  const meanError = scores.reduce((sum, q) => sum + errorFromQ(q), 0) / scores.length;
  return { q: qFromError(meanError), length: scores.length, minQ: Math.min(...scores) };
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** 0.001 stays decimal; smaller numbers become 2.00 × 10⁻⁴. */
export function formatProbability(p: number): string {
  if (p >= 0.001) return String(Number(p.toPrecision(3)));
  const [mantissa, exponent] = p.toExponential(2).split('e-');
  const sup = Array.from(exponent ?? '', (digit) => SUPERSCRIPT[Number(digit)]).join('');
  return `${mantissa} × 10⁻${sup}`;
}

export function formatAccuracy(p: number): string {
  const percent = (1 - p) * 100;
  const fixed = percent >= 99.99 ? percent.toFixed(6) : percent.toFixed(2);
  return `${fixed.replace(/\.?0+$/, '')}%`;
}

export function fastqChar(q: number, offset: Offset): string | null {
  const code = Math.round(q) + offset;
  return code >= 33 && code <= 126 ? String.fromCharCode(code) : null;
}
