import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { readStored, writeStored } from '@/lib/storage';
import commonEn from './common/en';
import commonZh from './common/zh-TW';

export const LANGS = ['en', 'zh-TW'] as const;
export type Lang = (typeof LANGS)[number];

export function normalizeLang(value: string | null | undefined): Lang | null {
  if (!value) return null;
  const lower = value.toLowerCase();
  if (lower.startsWith('zh')) return 'zh-TW';
  if (lower.startsWith('en')) return 'en';
  return null;
}

/** ?lang= wins, then the saved choice, then the browser language (any zh variant maps to zh-TW). */
export function detectLang(search: string, saved: string | null, browser: readonly string[]): Lang {
  const fromQuery = normalizeLang(new URLSearchParams(search).get('lang'));
  if (fromQuery) return fromQuery;
  const fromSaved = normalizeLang(saved);
  if (fromSaved) return fromSaved;
  for (const candidate of browser) {
    if (candidate.toLowerCase().startsWith('zh')) return 'zh-TW';
  }
  return 'en';
}

function initialLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  const lang = detectLang(
    window.location.search,
    readStored<string | null>('lang', null),
    navigator.languages ?? [navigator.language],
  );
  if (new URLSearchParams(window.location.search).has('lang')) writeStored('lang', lang);
  return lang;
}

void i18n.use(initReactI18next).init({
  lng: initialLang(),
  fallbackLng: 'en',
  supportedLngs: [...LANGS],
  defaultNS: 'common',
  ns: ['common'],
  resources: {
    en: { common: commonEn },
    'zh-TW': { common: commonZh },
  },
  interpolation: { escapeValue: false },
  returnNull: false,
  initAsync: false,
});

function syncDocument(lang: string) {
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}
syncDocument(i18n.language);
i18n.on('languageChanged', syncDocument);

export function setLang(lang: Lang): void {
  writeStored('lang', lang);
  void i18n.changeLanguage(lang);
}

export function currentLang(): Lang {
  return normalizeLang(i18n.language) ?? 'en';
}

/** Registers a tool's strings. Called once at module load by each tool, so strings travel with its code chunk. */
export function registerStrings<T extends object>(ns: string, en: T, zh: object): void {
  if (i18n.hasResourceBundle('en', ns)) return;
  i18n.addResourceBundle('en', ns, en, true, true);
  i18n.addResourceBundle('zh-TW', ns, zh, true, true);
}

export default i18n;
