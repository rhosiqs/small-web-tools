import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  picker: '飽和度與亮度',
  pickerValue: '飽和度 {{s}}%，亮度 {{v}}%',
  hue: '色相',
  input: '顏色',
  hint: '輸入 HEX、rgb(…)、hsl(…)、oklch(…) 或顏色名稱，所有格式會同時更新。',
  invalid: '無法辨識這個顏色。試試 #C2410C 或 rgb(194 65 12)。',
  eyedropper: '從螢幕上取色',
  pickMode: '選色方式',
  swatches: '色票',
  free: '自由選色',
  standard: '標準色彩',
  clearRecent: '清除',
  recent: '最近使用',
  formats: '格式',
  notes: {
    hex: '網頁、設計工具',
    rgb: 'CSS、螢幕',
    hsl: 'CSS，方便微調',
    hsb: 'Photoshop、Figma',
    cmyk: '印刷（近似值）',
    oklch: '新版 CSS',
    lab: '色彩科學',
  },
  copyFormat: '複製 {{format}}',
  onWhite: '白底 · 文字對比',
  onBlack: '黑底 · 文字對比',
  ratio: '{{ratio}} : 1',
  grades: { AAA: 'AAA', AA: 'AA', 'AA-large': '僅大字 AA', fail: '不合格' },
  scale: '明暗色階',
  tapToUse: '點一下即可使用',
  useColour: '使用 {{hex}}',
};

export default zh;
