import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  tabs: { wheel: '轉盤', shuffle: '洗牌與分組' },
  entries: '項目 · {{count}}',
  sort: '排序',
  hint: '每行一個項目，只儲存在這台裝置。',
  import: {
    button: '匯入',
    types: 'TXT、CSV 或 Excel（.xlsx）',
    formats: '可匯入的檔案',
    layout: {
      list: { files: 'TXT', rule: '每行一個項目' },
      table: { files: 'CSV、TSV、XLSX', rule: '每列一個項目，放哪一欄都可以，標題列可有可無' },
    },
    replaced: '清單已換成 {{name}}',
    column: '欄位',
    columnOption: '第 {{n}} 欄（{{sample}}）',
    titled: '第一列是標題',
    errors: {
      empty: '這個檔案裡沒有項目。',
      unreadable: '無法讀取這個檔案，請使用 TXT、CSV 或 Excel（.xlsx）。',
      oldExcel: '這個 Excel 檔是舊的 .xls 格式或有密碼，請先另存成 .xlsx 或 .csv。',
      tooLarge: '這個檔案超過 10 MB。',
    },
  },
  spin: '轉動',
  spinning: '轉動中…',
  result: '結果',
  resultEmpty: '轉動轉盤來抽一個。',
  picked: '轉盤選中',
  removeEntry: '從清單移除',
  close: '關閉',
  needTwo: '請至少輸入兩個項目。',
  removeWinner: '每次抽中後移除該項目',
  history: '紀錄',
  clearHistory: '清除紀錄',
  wheel: '有 {{count}} 個項目的轉盤',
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
