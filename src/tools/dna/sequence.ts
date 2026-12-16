import { aminoFor, ONE_LETTER } from '../codon/geneticCode';

const COMPLEMENT: Record<string, string> = {
  A: 'T',
  T: 'A',
  U: 'A',
  G: 'C',
  C: 'G',
  R: 'Y',
  Y: 'R',
  S: 'S',
  W: 'W',
  K: 'M',
  M: 'K',
  B: 'V',
  V: 'B',
  D: 'H',
  H: 'D',
  N: 'N',
};
const VALID = /[ACGTURYSWKMBDHVN]/;

export interface ParsedSequence {
  /** The bases as typed, upper case, without labels, spaces or ignored characters. */
  bases: string;
  kind: 'dna' | 'rna' | 'empty';
  ignored: string[];
  mixedTU: boolean;
  hasN: boolean;
  gcPercent: number;
  /** FASTA input: how many records were found. Only the first record is read. */
  records: number;
}

/** FASTA: drop header (>) and comment (;) lines and keep only the first record's sequence. */
function firstFastaRecord(input: string): { body: string; records: number } {
  const lines = input.split(/\r?\n/);
  const isHeader = (line: string) => line.trimStart().startsWith('>');
  const records = lines.filter(isHeader).length;
  if (!records) return { body: input, records: 0 };
  const start = lines.findIndex(isHeader);
  const next = lines.findIndex((line, index) => index > start && isHeader(line));
  const body = lines
    .slice(start + 1, next === -1 ? undefined : next)
    .filter((line) => !line.trimStart().startsWith(';'))
    .join('\n');
  return { body, records };
}

export function parseSequence(input: string): ParsedSequence {
  const { body, records } = firstFastaRecord(input);
  const text = body
    .toUpperCase()
    .replace(/^\s*[35]\s*['′’]?\s*-?/, '')
    .replace(/-?\s*[35]\s*['′’]?\s*$/, '');
  const ignored = new Set<string>();
  let bases = '';
  for (const char of text) {
    if (/\s|\d/.test(char)) continue;
    if (VALID.test(char)) bases += char;
    else ignored.add(char);
  }
  const hasU = bases.includes('U');
  const hasT = bases.includes('T');
  const gc = bases.match(/[GCS]/g)?.length ?? 0;
  return {
    bases,
    kind: !bases ? 'empty' : hasU && !hasT ? 'rna' : 'dna',
    ignored: [...ignored],
    mixedTU: hasU && hasT,
    hasN: bases.includes('N'),
    gcPercent: bases ? Math.round((gc / bases.length) * 100) : 0,
    records,
  };
}

export const reverse = (bases: string) => Array.from(bases).reverse().join('');

export function complement(bases: string, rna: boolean): string {
  return Array.from(bases, (base) => (rna && base === 'A' ? 'U' : (COMPLEMENT[base] ?? base))).join('');
}

/** Translates frame 1 of a 5'→3' sequence to one-letter amino acids; incomplete codons are dropped. */
export function translate(bases53: string): string {
  const rna = bases53.replace(/T/g, 'U');
  let out = '';
  for (let index = 0; index + 3 <= rna.length; index += 3) {
    const amino = aminoFor(rna.slice(index, index + 3));
    out += amino ? ONE_LETTER[amino] : 'X';
  }
  return out;
}

export function groupCodons(bases: string, size = 3): string {
  return bases.match(new RegExp(`.{1,${size}}`, 'g'))?.join(' ') ?? '';
}

export interface Conversions {
  reverseComplement: string;
  complement: string;
  reverse: string;
  transcribed: string;
  protein: string;
}

/** All results for a sequence. `direction` says how the input strand was typed. */
export function convertSequence(parsed: ParsedSequence, direction: '53' | '35'): Conversions {
  const rna = parsed.kind === 'rna';
  const s53 = direction === '53' ? parsed.bases : reverse(parsed.bases);
  return {
    reverseComplement: reverse(complement(s53, rna)),
    complement: complement(s53, rna),
    reverse: reverse(s53),
    transcribed: rna ? s53.replace(/U/g, 'T') : s53.replace(/T/g, 'U'),
    protein: translate(s53),
  };
}
