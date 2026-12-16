import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  tabs: { wheel: '轉盤', shuffle: '洗牌與分組' },
  entries: '項目 · {{count}}',
  entriesLabel: '項目',
  sort: '排序',
  placeholder: '每行一個項目',
  hint: '每行一個項目，只儲存在這台裝置。',
  spin: '轉動',
  spinning: '轉動中…',
  result: '結果',
  resultEmpty: '轉動轉盤來抽一個。',
  needTwo: '請至少輸入兩個項目。',
  removeWinner: '每次抽中後移除該項目',
  history: '紀錄',
  clearHistory: '清除紀錄',
  wheel: '有 {{count}} 個項目的轉盤',
  picked: '抽中：{{name}}',
  splitInto: '分成',
  justShuffle: '一份清單',
  groupsOption_one: '{{count}} 組',
  groupsOption_other: '{{count}} 組',
  shuffleAgain: '重新洗牌',
  order: '順序',
  group: '第 {{n}} 組',
  emptyShuffle: '在左邊輸入項目即可洗牌。',
};

export default zh;
