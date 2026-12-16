import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  kind: '輸入類型',
  kinds: { q: '分數 Q', p: '錯誤率 P', fastq: 'FASTQ' },
  value: '數值',
  formula: 'Q = −10 · log₁₀(P)。鹼基品質與比對品質（MAPQ）使用相同的尺度。',
  stringSummary: '{{count}} 個字元 · 依錯誤率平均 · 最低 Q{{min}}',
  errors: {
    q: '請輸入 0 到 300 的 Phred 分數。',
    p: '請輸入大於 0、最多 1 的錯誤機率。',
    fastq: '請輸入 FASTQ 品質字元，例如 I 或 5（並確認下方的位移值）。',
  },
  stats: { score: 'Phred 分數', error: '錯誤機率', accuracy: '判讀準確度', wrong: '約多少錯一個' },
  oneIn: '每 {{n}} 個錯 1 個',
  scale: '落在哪裡',
  scaleHint: '每多 10 分，錯誤少 10 倍',
  scaleLabel: 'Phred 分數尺度，從 Q0 到 Q60',
  marks: { mapq: 'MAPQ 60' },
  fastqTitle: 'FASTQ 字元',
  offset: '品質位移',
  ascii: 'ASCII {{code}}',
  offsetNote: 'Illumina 1.8 以後與 Sanger 使用 Phred+33；舊版 Illumina 1.3–1.7 使用 +64。',
  common: '常見分數',
  tapToUse: '點一下即可使用',
  table: { q: 'Q', error: '錯誤率', accuracy: '準確度' },
  use: '使用 Q {{q}}',
};

export default zh;
