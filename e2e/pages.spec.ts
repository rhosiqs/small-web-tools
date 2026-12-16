import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fresh, PAGES, watch } from './helpers';

// Every page, in both languages: it renders a heading, shows no raw translation keys,
// raises no errors or CSP violations, and passes axe (WCAG 2.2 AA).
for (const lang of ['en', 'zh-TW'] as const) {
  for (const path of PAGES) {
    test(`${path} works in ${lang}`, async ({ page }) => {
      const { expectClean } = watch(page);
      await fresh(page, lang, lang === 'en' ? 'light' : 'dark');
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      if (path !== '/') await expect(page.locator('main h1').first()).toBeVisible();
      else await expect(page.getByRole('searchbox').or(page.getByRole('textbox')).first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      const text = await page.locator('body').innerText();
      expect(text, 'a translation key leaked into the page').not.toMatch(
        /\b(common|tools|meta|tool)\.[a-z]+\.[a-zA-Z]+/,
      );
      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const summary = axe.violations.map(
        (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
      );
      expect(summary).toEqual([]);
      expectClean();
    });
  }
}
