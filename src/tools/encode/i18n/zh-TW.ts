import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  tabs: { base64: 'Base64', url: 'URL', unicode: 'Unicode', hex: 'Hex／ASCII' },
  direction: '方向',
  encode: '編碼',
  decode: '解碼',
  plainText: '純文字',
  input: '{{name}} 輸入',
  result: '{{name}} 結果',
  placeholder: '在這裡輸入或貼上',
  count: '{{chars}} 個字元 · {{bytes}} 位元組',
  swap: '對調輸入與結果',
  format: '格式',
  options: {
    urlSafe: '網址安全字元（- 與 _）',
    keepReserved: '保留 / ? & = 不轉換',
    escapeAll: '每個字元都轉義，不只非 ASCII',
    spaced: '位元組之間加空格',
  },
  styles: { escape: '\\u 轉義', codepoint: 'U+ 碼位', hex: '十六進位', decimal: '十進位' },
  cross: {
    link: '要換算數字的進位（例如 255 → FF）？',
    open: '數字轉換',
    numberHint:
      '編碼會把「{{input}}」當成文字，每個數字各變成一個位元組。要算出它的 Hex 數值，請用數字轉換。',
    hexNumberHint: '這看起來是一個 Hex 數字，不是文字的位元組。',
    numberAction: '當成數字換算',
  },
  invalidTitle: '這不是有效的 {{name}}。',
  errors: {
    'bad-chars': '含有不屬於這種格式的字元。',
    'bad-length': '看起來被截斷了：結尾少了字元。',
    'not-utf8': '這些位元組不是 UTF-8 文字。',
    'bad-percent': '有個 % 後面不是有效的位元組。',
    'bad-codepoint': '有個碼位超出範圍。',
    'odd-length': '十六進位每個位元組需要兩個數字。',
    'bad-byte': '每個位元組必須介於 0 到 255。',
    generic: '檢查是否少了字元，或切換到「編碼」。',
  },
};

export default zh;
