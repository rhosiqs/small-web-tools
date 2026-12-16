import { describe, expect, it } from 'vitest';
import { convertSequence, groupCodons, parseSequence, translate } from './sequence';

describe('DNA/RNA', () => {
  const parsed = parseSequence("5'-ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG-3'");

  it('parses labels, type and GC', () => {
    expect(parsed.bases).toBe('ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG');
    expect(parsed.kind).toBe('dna');
    expect(parsed.gcPercent).toBe(56);
    expect(parsed.ignored).toEqual([]);
  });

  it('converts like the design', () => {
    const out = convertSequence(parsed, '53');
    expect(groupCodons(out.reverseComplement)).toBe('CTA TCG GGC ACC CTT TCA GCG GCC CAT TAC AAT GGC CAT');
    expect(groupCodons(out.complement)).toBe('TAC CGG TAA CAT TAC CCG GCG ACT TTC CCA CGG GCT ATC');
    expect(groupCodons(out.reverse)).toBe('GAT AGC CCG TGG GAA AGT CGC CGG GTA ATG TTA CCG GTA');
    expect(groupCodons(out.transcribed)).toBe('AUG GCC AUU GUA AUG GGC CGC UGA AAG GGU GCC CGA UAG');
    expect(out.protein).toBe('MAIVMGR*KGAR*');
  });

  it('handles RNA, 3→5 input and IUPAC codes', () => {
    const rna = parseSequence('aug gcu');
    expect(rna.kind).toBe('rna');
    expect(convertSequence(rna, '53').reverseComplement).toBe('AGCCAU');
    expect(convertSequence(parseSequence('TAC'), '35').transcribed).toBe('CAU');
    expect(convertSequence(parseSequence('ARN'), '53').complement).toBe('TYN');
  });

  it('reports ignored characters and mixed T/U', () => {
    const odd = parseSequence('ATGX!U');
    expect(odd.ignored).toEqual(['X', '!']);
    expect(odd.mixedTU).toBe(true);
    expect(parseSequence('').kind).toBe('empty');
  });

  it('translates only complete codons', () => {
    expect(translate('ATGAA')).toBe('M');
    expect(translate('ATGNNN')).toBe('MX');
  });
});

describe('FASTA input', () => {
  it('skips the header so its letters never become bases', () => {
    const parsed = parseSequence('>seq1 test sample\nATGAAA\nTTT');
    expect(parsed.bases).toBe('ATGAAATTT');
    expect(parsed.ignored).toEqual([]);
    expect(parsed.records).toBe(1);
  });
  it('reads only the first of several records', () => {
    const parsed = parseSequence('>a\nATG\n;comment\nCCC\n>b\nGGGG');
    expect(parsed.bases).toBe('ATGCCC');
    expect(parsed.records).toBe(2);
  });
});
