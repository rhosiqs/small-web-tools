/** Settings and export for "code as an image". */
import { EXTENSIONS, type Language } from './highlight';

export const BACKGROUNDS = {
  sunset: 'linear-gradient(135deg, #FF8A4C, #C2410C)',
  ocean: 'linear-gradient(135deg, #60A5FA, #1D4ED8)',
  mint: 'linear-gradient(135deg, #7ED9C6, #0F6E66)',
  paper: '#EFEDE7',
  none: 'transparent',
} as const;
export type BackgroundId = keyof typeof BACKGROUNDS;
export const BACKGROUND_IDS = Object.keys(BACKGROUNDS) as BackgroundId[];

export interface CodeImageSettings {
  theme: 'light' | 'dark';
  background: BackgroundId;
  padding: number;
  fontSize: number;
  title: string;
  lineNumbers: boolean;
  windowButtons: boolean;
  scale: 1 | 2 | 3;
}

export const DEFAULT_SETTINGS: CodeImageSettings = {
  theme: 'dark',
  background: 'sunset',
  padding: 48,
  fontSize: 15,
  title: 'base64.ts',
  lineNumbers: true,
  windowButtons: true,
  scale: 2,
};

export const PADDING = { min: 0, max: 96 } as const;
export const FONT_SIZE = { min: 11, max: 22 } as const;

export function isSettings(value: unknown): value is CodeImageSettings {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    (v.theme === 'light' || v.theme === 'dark') &&
    BACKGROUND_IDS.includes(v.background as BackgroundId) &&
    typeof v.padding === 'number' &&
    v.padding >= PADDING.min &&
    v.padding <= PADDING.max &&
    typeof v.fontSize === 'number' &&
    v.fontSize >= FONT_SIZE.min &&
    v.fontSize <= FONT_SIZE.max &&
    typeof v.title === 'string' &&
    typeof v.lineNumbers === 'boolean' &&
    typeof v.windowButtons === 'boolean' &&
    (v.scale === 1 || v.scale === 2 || v.scale === 3)
  );
}

export const WINDOW_COLOURS = {
  light: { background: '#FFFFFF', text: '#1F2328' },
  dark: { background: '#0D1117', text: '#E6EDF3' },
} as const;

export function snippetName(language: Language | null): string {
  return language
    ? language === 'docker'
      ? 'Dockerfile'
      : `snippet.${EXTENSIONS[language]}`
    : 'snippet.txt';
}

/** PNG file name from a window title: "base64.ts" → "base64-ts.png". */
export function imageFileName(title: string): string {
  const base = title
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'code'}.png`;
}

/** Render a DOM node to PNG. The editing textarea is left out; only the drawn code is captured. */
export async function captureNode(node: HTMLElement, scale: number): Promise<Blob> {
  const { domToBlob } = await import('modern-screenshot');
  const blob = await domToBlob(node, {
    scale,
    type: 'image/png',
    filter: (element) => !(element instanceof HTMLTextAreaElement),
  });
  if (!blob) throw new Error('capture');
  return blob;
}
