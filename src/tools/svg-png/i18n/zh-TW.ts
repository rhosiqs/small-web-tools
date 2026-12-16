import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  source: 'SVG',
  open: '開啟 .svg',
  placeholder: '貼上 SVG 程式碼，或把 .svg 檔拖到這裡',
  preview: '預覽',
  size: '{{width}} × {{height}} px',
  output: 'PNG 輸出',
  scale: '倍率',
  width: '寬度',
  height: '高度',
  lockRatio: '維持比例',
  background: '背景',
  backgrounds: { clear: '透明', white: '白色', custom: '自訂顏色' },
  backgroundColour: '背景顏色',
  fileName: '檔名',
  megapixels: '{{mp}} 百萬像素 · 每邊上限 {{max}} px',
  download: '下載 PNG',
  copyImage: '複製圖片',
  copied: '已複製圖片',
  copyFailed: '這個瀏覽器無法複製圖片，請改用下載。',
  removed_one: '預覽前已移除 {{count}} 個不安全的項目（{{kinds}}）。',
  removed_other: '預覽前已移除 {{count}} 個不安全的項目（{{kinds}}）。',
  kinds: {
    script: '程式碼',
    handler: '事件處理器',
    foreign: '內嵌 HTML',
    external: '外部連結',
    embed: '內嵌物件',
  },
  errors: {
    empty: '請貼上 SVG 程式碼或開啟檔案。',
    parse: '這不是有效的 SVG，請確認每個標籤都有關閉。',
    'not-svg': '程式碼不是以 <svg> 元素開頭。',
    render: '瀏覽器無法繪製這個 SVG。',
  },
};

export default zh;
