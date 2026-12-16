import { expect, test } from '@playwright/test';
import { fresh, PAGES } from './helpers';

// Headless Chromium hides scrollbars by default. Show classic ones, as on Windows, so a page
// that scrolls would shift centred content if the scrollbar's space were not reserved.
test.use({
  launchOptions: {
    ignoreDefaultArgs: ['--hide-scrollbars'],
    ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
  },
});

test('the header sits in the same place on every page', async ({ page }) => {
  await fresh(page);
  const boxes: Record<string, { home: number; actions: number; height: number }> = {};
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.locator('header a').first()).toBeVisible();
    boxes[path] = await page.evaluate(() => {
      const header = document.querySelector('header') as HTMLElement;
      const home = (header.querySelector('a') as HTMLElement).getBoundingClientRect();
      const theme = header.querySelector('button:last-of-type') as HTMLElement;
      return {
        home: home.left,
        actions: Math.round(theme.getBoundingClientRect().right),
        height: header.getBoundingClientRect().height,
      };
    });
  }
  const expected = boxes['/'];
  for (const [path, box] of Object.entries(boxes)) expect(box, path).toEqual(expected);
});
