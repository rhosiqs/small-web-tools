const en = {
  sequence: 'Sequence',
  types: { dna: 'DNA', rna: 'RNA', empty: 'Empty' },
  length: '{{count}} bases · GC {{gc}}%',
  direction: 'Input strand is',
  group: 'Group',
  groups: { none: 'None', codons: 'Codons' },
  notes: {
    accepted: 'Standard bases and IUPAC codes (R Y S W K M B D H V N) are accepted.',
    ignored: 'Ignored characters that aren’t bases: {{chars}}',
    mixed: 'Both T and U found. Treated as DNA.',
    fastaMany: '{{count}} FASTA sequences found. Only the first one is used.',
    n: 'N means any base; it stays N in every result.',
  },
  rows: {
    reverseComplement: 'Reverse complement',
    complement: 'Complement',
    reverse: 'Reverse',
    transcribedDna: 'Transcribed mRNA',
    transcribedRna: 'Reverse transcribed DNA',
    protein: 'Protein (frame 1)',
  },
  dirs: { d53: '5′ → 3′', d35: '3′ → 5′', asTyped: '3′ → 5′ as typed', oneLetter: 'one-letter codes' },
  copyRow: 'Copy {{name}}',
  results: 'Results',
  doubleStrand: 'Double strand',
  firstBases: 'first {{count}} bases',
  bonds: 'Lines = hydrogen bonds',
  figureLabel: 'Double strand of the first {{count}} bases with hydrogen bonds',
};

export default en;
