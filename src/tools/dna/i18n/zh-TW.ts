import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  sequence: '序列',
  types: { dna: 'DNA', rna: 'RNA', empty: '空白' },
  length: '{{count}} 個鹼基 · GC {{gc}}%',
  direction: '輸入股方向',
  group: '分組',
  groups: { none: '不分組', codons: '密碼子' },
  notes: {
    accepted: '接受標準鹼基與 IUPAC 代碼（R Y S W K M B D H V N）。',
    ignored: '已忽略非鹼基字元：{{chars}}',
    mixed: '同時出現 T 與 U，視為 DNA。',
    fastaMany: '找到 {{count}} 段 FASTA 序列，只使用第一段。',
    n: 'N 代表任意鹼基，在所有結果中保持為 N。',
  },
  rows: {
    reverseComplement: '反向互補',
    complement: '互補',
    reverse: '反向',
    transcribedDna: '轉錄的 mRNA',
    transcribedRna: '反轉錄的 DNA',
    protein: '蛋白質（讀框 1）',
  },
  dirs: { d53: '5′ → 3′', d35: '3′ → 5′', asTyped: '3′ → 5′（依輸入）', oneLetter: '單字母代碼' },
  copyRow: '複製{{name}}',
  results: '結果',
  doubleStrand: '雙股',
  firstBases: '前 {{count}} 個鹼基',
  bonds: '線條 = 氫鍵',
  figureLabel: '前 {{count}} 個鹼基的雙股與氫鍵示意圖',
};

export default zh;
