import { expect, test } from '@playwright/test';
import { fresh, PAGES, watch } from './helpers';

// On a phone, no page may scroll sideways: wide tables scroll inside their card.
for (const path of PAGES) {
  test(`${path} fits a phone screen`, async ({ page }) => {
    const { expectClean } = watch(page);
    await fresh(page, 'zh-TW', 'dark');
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expectClean();
  });
}
