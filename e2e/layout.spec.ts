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

// Terry's rule: the header and footer stay slim so the tools get the window.
for (const lang of ['en', 'zh-TW'] as const) {
  test(`the header and footer stay slim in ${lang}`, async ({ page }) => {
    await fresh(page, lang);
    await page.goto('/qr');
    for (const [width, header, footer] of [
      [1440, 35, 36],
      [1024, 35, 36],
      [390, 35, 70],
    ] as const) {
      await page.setViewportSize({ width, height: 844 });
      const heights = await page.evaluate(() =>
        ['header', 'footer'].map((bar) => document.querySelector(bar)?.getBoundingClientRect().height ?? 0),
      );
      expect(heights[0], `header at ${width}`).toBe(header);
      expect(heights[1], `footer at ${width}`).toBeLessThanOrEqual(footer);
    }
  });
}

test('the whole height of the header presses its buttons', async ({ page }) => {
  await fresh(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/qr');
  const buttons = page.locator('header button');
  await expect(buttons).toHaveCount(4);
  const missed = await buttons.evaluateAll((all) =>
    all.flatMap((button) => {
      const { left, width } = button.getBoundingClientRect();
      return [1, 33]
        .filter((y) => !button.contains(document.elementFromPoint(left + width / 2, y)))
        .map((y) => `${button.getAttribute('aria-label')} at ${y}px`);
    }),
  );
  expect(missed).toEqual([]);
});

// Common browser windows at 100% zoom, from a small laptop with a bookmarks bar to a 1440p screen.
const WINDOWS = [
  [1280, 553],
  [1280, 585],
  [1366, 650],
  [1440, 790],
  [1536, 730],
  [1920, 945],
  [2560, 1305],
] as const;

for (const lang of ['en', 'zh-TW'] as const) {
  // Arginine has the longest side chain and leucine two rows of codons, so they need the most room.
  for (const path of ['/mermaid', '/codon', '/codon?codon=CGU', '/codon?codon=CUU']) {
    test(`${path} fills the window without scrolling in ${lang}`, async ({ page }) => {
      await fresh(page, lang);
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      for (const [width, height] of WINDOWS) {
        // The codon table keeps comfortable rows, so it needs a taller window.
        if (path.startsWith('/codon') && height < 730) continue;
        await page.setViewportSize({ width, height });
        await expect
          .poll(
            () =>
              page.evaluate(() => {
                const root = document.documentElement;
                const footer = document.querySelector('footer') as HTMLElement;
                // Content must also stay inside its own card.
                const spills = [...document.querySelectorAll('main section')].filter(
                  (card) => card.scrollHeight > card.clientHeight + 1,
                ).length;
                return {
                  scroll: root.scrollHeight - window.innerHeight,
                  below: Math.round(window.innerHeight - footer.getBoundingClientRect().bottom),
                  spills,
                };
              }),
            { message: `${width} × ${height}` },
          )
          .toEqual({ scroll: 0, below: 0, spills: 0 });
      }
    });
  }
}

test('Codon Table: a low window scrolls instead of squeezing the rows', async ({ page }) => {
  await fresh(page);
  await page.setViewportSize({ width: 1280, height: 585 });
  await page.goto('/codon?codon=CGU');
  const codon = page.getByRole('button', { name: 'Codon CGU: Arginine' });
  await expect(codon).toBeVisible();
  const height = await codon.evaluate((element) => element.parentElement?.getBoundingClientRect().height);
  expect(height).toBeGreaterThanOrEqual(24.5);
  const spills = await page.evaluate(
    () =>
      [...document.querySelectorAll('main section')].filter(
        (card) => card.scrollHeight > card.clientHeight + 1,
      ).length,
  );
  expect(spills).toBe(0);
});

test('Mermaid: the diagram fits the preview until someone zooms', async ({ page }) => {
  await fresh(page);
  await page.setViewportSize({ width: 1366, height: 650 });
  await page.goto('/mermaid');
  const diagram = page.getByRole('img', { name: 'Diagram' });
  await expect(diagram).toBeVisible();
  const overflows = () =>
    diagram.evaluate((element) => {
      const area = element.parentElement?.parentElement as HTMLElement;
      return area.scrollHeight > area.clientHeight || area.scrollWidth > area.clientWidth;
    });
  await expect.poll(overflows).toBe(false);
  const reset = page.getByRole('button', { name: /reset zoom/ });
  const fitted = await reset.innerText();
  expect(fitted).not.toBe('100%');
  for (let i = 0; i < 9; i += 1) await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(reset).toHaveText('400%');
  expect(await overflows()).toBe(true);
  await reset.click();
  await expect(reset).toHaveText(fitted);
  expect(await overflows()).toBe(false);
});

test('Codon Table: the group editor opens over the table and Escape closes it', async ({ page }) => {
  await fresh(page);
  await page.setViewportSize({ width: 1280, height: 790 });
  await page.goto('/codon');
  await page.getByRole('button', { name: 'Custom group' }).click();
  await expect(page.getByLabel('Group name')).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Group name')).toHaveCount(0);
});
