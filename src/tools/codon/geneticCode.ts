// The standard genetic code (NCBI translation table 1), written from the textbook table.

export const BASES_RNA = ['U', 'C', 'A', 'G'] as const;
export type RnaBase = (typeof BASES_RNA)[number];

export type AminoCode =
  | 'Phe'
  | 'Leu'
  | 'Ile'
  | 'Met'
  | 'Val'
  | 'Ser'
  | 'Pro'
  | 'Thr'
  | 'Ala'
  | 'Tyr'
  | 'His'
  | 'Gln'
  | 'Asn'
  | 'Lys'
  | 'Asp'
  | 'Glu'
  | 'Cys'
  | 'Trp'
  | 'Arg'
  | 'Gly'
  | 'Stop';

/** Codons in table order: first base, then second, then third, each U C A G. */
const AMINO_BY_INDEX: AminoCode[] = (
  'Phe Phe Leu Leu Ser Ser Ser Ser Tyr Tyr Stop Stop Cys Cys Stop Trp ' +
  'Leu Leu Leu Leu Pro Pro Pro Pro His His Gln Gln Arg Arg Arg Arg ' +
  'Ile Ile Ile Met Thr Thr Thr Thr Asn Asn Lys Lys Ser Ser Arg Arg ' +
  'Val Val Val Val Ala Ala Ala Ala Asp Asp Glu Glu Gly Gly Gly Gly'
)
  .trim()
  .split(' ')
  .map((value) => value as AminoCode);

// AMINO_BY_INDEX is ordered first base, second base, third base. Our loop order below matches it.
export const CODON_TABLE: Readonly<Record<string, AminoCode>> = (() => {
  const table: Record<string, AminoCode> = {};
  let index = 0;
  for (const first of BASES_RNA) {
    for (const second of BASES_RNA) {
      for (const third of BASES_RNA) {
        table[first + second + third] = AMINO_BY_INDEX[index]!;
        index += 1;
      }
    }
  }
  return table;
})();

export const ONE_LETTER: Readonly<Record<AminoCode, string>> = {
  Phe: 'F',
  Leu: 'L',
  Ile: 'I',
  Met: 'M',
  Val: 'V',
  Ser: 'S',
  Pro: 'P',
  Thr: 'T',
  Ala: 'A',
  Tyr: 'Y',
  His: 'H',
  Gln: 'Q',
  Asn: 'N',
  Lys: 'K',
  Asp: 'D',
  Glu: 'E',
  Cys: 'C',
  Trp: 'W',
  Arg: 'R',
  Gly: 'G',
  Stop: '*',
};

export const START_CODON = 'AUG';
export const STOP_NAMES: Readonly<Record<string, 'ochre' | 'amber' | 'opal'>> = {
  UAA: 'ochre',
  UAG: 'amber',
  UGA: 'opal',
};

export function aminoFor(codon: string): AminoCode | undefined {
  return CODON_TABLE[codon.toUpperCase().replace(/T/g, 'U')];
}

export function codonsFor(amino: AminoCode): string[] {
  return Object.keys(CODON_TABLE).filter((codon) => CODON_TABLE[codon] === amino);
}
