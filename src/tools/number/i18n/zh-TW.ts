import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  number: '數字',
  inputBase: '輸入進位',
  short: { bin: 'BIN', oct: 'OCT', dec: 'DEC', hex: 'HEX', b60: '60 進位', roman: '羅馬' },
  names: {
    bin: '二進位',
    oct: '八進位',
    dec: '十進位',
    hex: '十六進位',
    b60: '六十進位',
    roman: '羅馬數字',
  },
  reading: '以{{name}}解讀。空格、逗號與底線會被忽略。',
  invalid: '「{{input}}」不是有效的{{name}}數字。',
  invalidRoman: '請用 I、V、X、L、C、D、M 依標準順序書寫（1 到 3,999）。',
  romanRange: '只支援 1 到 3,999',
  copyValue: '複製{{name}}',
  results: '轉換結果',
  glance: '0–15 對照表',
  tapToUse: '點一下即可使用',
  cross: {
    link: '要把文字轉成 Hex 位元組（例如「Hi」→ 48 69）？',
    open: '編碼解碼',
    textHint: '這看起來是文字，不是數字。',
    textAction: '把文字轉成 Hex 位元組',
    bytesHint: '像這樣兩兩一組的，通常是某段文字的位元組。',
    bytesAction: '解碼成文字',
  },
  use: '使用 {{value}}',
};

export default zh;
