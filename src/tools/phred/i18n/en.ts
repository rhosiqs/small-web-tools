const en = {
  kind: 'Input type',
  kinds: { q: 'Score Q', p: 'Error P', fastq: 'FASTQ' },
  value: 'Value',
  formula: 'Q = −10 · log₁₀(P). Base quality and mapping quality (MAPQ) use the same scale.',
  stringSummary: '{{count}} characters · mean of their error rates · lowest Q{{min}}',
  errors: {
    q: 'Enter a Phred score from 0 to 300.',
    p: 'Enter an error probability above 0 and up to 1.',
    fastq: 'Type FASTQ quality characters, e.g. I or 5 (check the offset below).',
  },
  stats: {
    score: 'Phred score',
    error: 'Error probability',
    accuracy: 'Call accuracy',
    wrong: 'Wrong about',
  },
  oneIn: '1 in {{n}}',
  scale: 'Where it sits',
  scaleHint: 'Every 10 points = 10× fewer errors',
  scaleLabel: 'Phred score scale from Q0 to Q60',
  marks: { mapq: 'MAPQ 60' },
  fastqTitle: 'FASTQ character',
  offset: 'Quality offset',
  ascii: 'ASCII {{code}}',
  offsetNote: 'Illumina 1.8+ and Sanger use Phred+33. Old Illumina 1.3–1.7 used +64.',
  common: 'Common scores',
  tapToUse: 'Tap to use',
  table: { q: 'Q', error: 'Error', accuracy: 'Accuracy' },
  use: 'Use Q {{q}}',
};

export default en;
