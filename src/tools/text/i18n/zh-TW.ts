import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  groups: { case: '大小寫', code: '程式命名', slashes: '斜線' },
  ops: {
    upper: 'UPPERCASE',
    lower: 'lowercase',
    title: 'Title Case',
    sentence: 'Sentence case',
    invert: 'iNVERT',
    camel: 'camelCase',
    pascal: 'PascalCase',
    snake: 'snake_case',
    kebab: 'kebab-case',
    constant: 'CONSTANT',
    toForward: '\\ → /',
    toBack: '/ → \\',
    doubleBack: '\\ → \\\\',
    fileUrl: '路徑 → file://',
  },
  opNames: {
    toForward: '反斜線轉斜線',
    toBack: '斜線轉反斜線',
    doubleBack: '反斜線加倍',
    fileUrl: '路徑轉檔案網址',
  },
  input: '文字',
  placeholder: '輸入或貼上文字',
  result: '結果 · {{op}}',
  count: '{{words}} 個字 · {{chars}} 個字元',
  keep: '保持原樣：',
  keepPlaceholder: '例如 GitHub, API',
};

export default zh;
