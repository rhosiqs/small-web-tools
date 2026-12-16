import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  stats: {
    words: '字數',
    characters: '字元',
    noSpaces: '不含空白',
    cjk: '中日文字元',
    sentences: '句子',
    paragraphs: '段落',
    reading: '閱讀時間',
    speaking: '朗讀時間',
  },
  text: '文字',
  speed: '閱讀速度',
  speeds: { slow: '慢', average: '一般', fast: '快' },
  seconds: '{{count}} 秒',
  minutes: '約 {{count}} 分鐘',
  note: '{{count}} 行 · 每個漢字算一個字；表情符號算一個字元。',
  topWords: '常用字',
};

export default zh;
