import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  template: '範本',
  templates: {
    flowchart: '流程圖',
    sequence: '循序圖',
    class: '類別圖',
    gantt: '甘特圖',
    pie: '圓餅圖',
    mindmap: '心智圖',
  },
  templateLabel: '範本：{{name}}',
  templateReplaced: '已換成「{{name}}」範本',
  theme: '圖表主題',
  themes: { default: '預設', neutral: '中性', dark: '深色', forest: '森林' },
  themeLabel: '主題：{{name}}',
  background: '背景',
  backgrounds: { solid: '實色', clear: '透明' },
  source: '原始碼',
  open: '開啟 .mmd',
  placeholder: '輸入或貼上 Mermaid 程式碼',
  preview: '預覽',
  status: { rendering: '繪製中…', ok: '在本機繪製', stale: '顯示上一個可用版本' },
  zoomIn: '放大',
  zoomOut: '縮小',
  zoomReset: '重設縮放',
  fullscreen: '全螢幕',
  pngScale: 'PNG 倍率',
  downloadPng: 'PNG',
  downloadPngFull: '下載 PNG',
  downloadSvg: '下載 SVG',
  downloadSource: '下載 Mermaid 原始碼',
  diagram: '圖表預覽',
  loading: '正在載入繪圖引擎…',
  loadFailed: '繪圖引擎載入失敗。請檢查網路後重新整理頁面。',
  empty: '輸入 Mermaid 程式碼即可看到圖表。',
  errors: {
    line: '第 {{line}} 行：',
    noType: '第一行必須寫圖表類型，例如 flowchart、sequenceDiagram 或 pie。',
    syntax: 'Mermaid 看不懂這一行。',
    unknown: 'Mermaid 看不懂這張圖。',
    stale: '預覽顯示的是上一個可用的版本。',
    export: '瀏覽器無法把這張圖轉成 PNG。',
  },
};

export default zh;
