import { expect, type Page } from '@playwright/test';
import { TOOLS } from '../src/tools/registry';

const TOOL_PATHS = TOOLS.map((tool) => tool.path);
export const PAGES = ['/', ...TOOL_PATHS, '/changelog', '/privacy', '/terms'];

/** Collects page errors, console errors and CSP violations; call `expectClean()` at the end. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    // /api/* is not served in tests unless a test mocks it, so 404s for it are expected.
    if (message.type() === 'error' && !/status of 404/.test(message.text())) problems.push(message.text());
  });
  void page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP blocked ${event.blockedURI} (${event.violatedDirective})`);
    });
  });
  return {
    problems,
    expectClean: () => expect(problems, problems.join('\n')).toEqual([]),
  };
}

/** Starts every test from a known state: English, light theme, nothing saved. */
export async function fresh(page: Page, lang: 'en' | 'zh-TW' = 'en', theme: 'light' | 'dark' = 'light') {
  await page.addInitScript(
    ([lang, theme]) => {
      if (sessionStorage.getItem('e2e-ready')) return;
      localStorage.clear();
      localStorage.setItem('swt.lang', JSON.stringify(lang));
      localStorage.setItem('swt.theme', JSON.stringify(theme));
      sessionStorage.setItem('e2e-ready', '1');
    },
    [lang, theme] as const,
  );
}
