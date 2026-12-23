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

test('an open video fits a phone screen, timeline included', async ({ page }) => {
  await fresh(page, 'zh-TW', 'dark');
  await page.goto('/media');
  await page.locator('input[type=file]').first().setInputFiles('e2e/fixtures/clip.webm');
  const timeline = page.getByRole('slider');
  await expect(timeline).toBeInViewport({ ratio: 1 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
