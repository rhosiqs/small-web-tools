import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { fresh, PAGES, watch } from './helpers';

const savedKeys = (page: Page) => page.evaluate(() => Object.keys(localStorage));
const trash = (page: Page) => page.locator('header').getByRole('button', { name: 'Clear stored data' });

test('the header button clears saved data only after the question is confirmed', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/markdown');
  await page.getByRole('button', { name: 'Add to favourites' }).click();
  const editor = page.locator('textarea').first();
  await editor.fill('# My notes');
  await expect.poll(() => savedKeys(page)).toContain('swt.favourites');

  const panel = page.getByRole('dialog', { name: 'Clear stored data' });
  await trash(page).click();
  await expect(panel.getByRole('button', { name: 'Cancel' })).toBeFocused();
  const axe = await new AxeBuilder({ page }).include('header').analyze();
  expect(axe.violations.map((violation) => violation.id)).toEqual([]);

  // A second press of Enter, Escape or a click elsewhere all keep the data.
  await page.keyboard.press('Enter');
  await expect(panel).toBeHidden();
  await trash(page).click();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await trash(page).click();
  await page.getByRole('heading', { name: 'Markdown & HTML' }).click();
  await expect(panel).toBeHidden();
  expect(await savedKeys(page)).toContain('swt.favourites');
  await expect(editor).toHaveValue('# My notes');

  await trash(page).click();
  await panel.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByText('Stored data cleared')).toBeVisible();
  await expect(editor).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Add to favourites' })).toBeVisible();
  expect(await savedKeys(page)).toEqual([]);

  await trash(page).click();
  await expect(panel).toBeHidden();
  await expect(page.getByText('Nothing is saved in this browser.')).toBeVisible();
  expectClean();
});

test('no page saves something again right after a clear', async ({ page }) => {
  test.slow();
  await fresh(page);
  for (const path of PAGES) {
    await page.goto(path);
    await page.evaluate(() => localStorage.setItem('swt.theme', '"light"'));
    await trash(page).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Clear', exact: true }).click();
    await page.waitForLoadState('networkidle');
    expect(await savedKeys(page), path).toEqual([]);
  }
});

test('clearing takes back a remembered server permission on the open page', async ({ page }) => {
  await fresh(page);
  await page.goto('/currency');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: /^Allow/ }).click();
  await expect.poll(() => savedKeys(page)).toContain('swt.consent.rates');
  await trash(page).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Allow/ })).toBeVisible();
});

test('the site name never wraps in the header of a narrow phone', async ({ page }) => {
  await fresh(page);
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 740 });
    for (const path of ['/', '/qr']) {
      await page.goto(path);
      await expect(trash(page)).toBeInViewport({ ratio: 1 });
      const name = await page.locator('header a span').boundingBox();
      expect(name?.height ?? 0, `${path} at ${width}`).toBeLessThan(30);
    }
  }
});

test('the footer shows the latest release only, and the page names the exact build', async ({ page }) => {
  const describe = (options = '') =>
    execSync(`git describe --tags --match "v[0-9]*.[0-9]*.[0-9]*" ${options}`).toString().trim();
  await fresh(page);
  await page.goto('/');
  await expect(page.getByRole('contentinfo').getByText(/^v\d/)).toHaveText(describe('--abbrev=0'));
  await expect(page.locator('meta[name="build"]')).toHaveAttribute('content', describe());
});

test('the changelog lists every version tag, newest first', async ({ page }) => {
  const tags = execSync("git tag --list 'v[0-9]*'").toString().split('\n').filter(Boolean);
  await fresh(page);
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Changelog' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Changelog' })).toBeVisible();
  const links = page.locator('main a[href*="/releases/tag/"]');
  const listed = await links.evaluateAll((all) => all.map((a) => a.getAttribute('href')?.split('/').pop()));
  expect([...listed].sort()).toEqual([...tags].sort());
  expect(listed.indexOf('v0.13.1')).toBeLessThan(listed.indexOf('v0.13.1-beta'));
  expect(listed.at(-1)).toBe('v0.1.0-alpha');
  await page.getByRole('navigation', { name: 'Version groups' }).getByRole('link', { name: 'v0.9' }).click();
  await expect(page.locator('a[href$="v0.9.14-beta"]')).toBeInViewport();
});

test('the terms show the LICENSE file and link the licences of what is bundled', async ({
  page,
  request,
}) => {
  await fresh(page, 'zh-TW');
  await page.goto('/terms');
  const words = (text: string) => text.split(/\s+/).filter(Boolean).join(' ');
  const shown = await page.getByRole('region', { name: '授權條款全文' }).innerText();
  expect(words(shown)).toBe(words(readFileSync('LICENSE', 'utf8')));
  const href = await page.getByRole('link', { name: '各自的授權' }).getAttribute('href');
  const licences = await (await request.get(href ?? '')).text();
  for (const name of ['react', 'mediabunny', '@fontsource-variable/noto-sans-tc'])
    expect(licences).toContain(`## ${name} - `);
});

for (const width of [1440, 390]) {
  test(`the changelog highlights the version group being read (${width} px)`, async ({ page }) => {
    test.setTimeout(90_000); // Scrolls the whole page, which grows with every release.
    const { expectClean } = watch(page);
    await fresh(page);
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/changelog');
    const nav = page.getByRole('navigation', { name: 'Version groups' });
    const current = nav.locator('[aria-current]');
    // Every release adds to this page, so nothing here may name the newest version or assume a length.
    await expect(nav.getByRole('link').first()).toBeVisible();
    const groups = await nav.getByRole('link').allInnerTexts();
    await expect(current).toHaveText(groups[0] ?? '');

    // Scrolling through the page visits every group in order, and its link stays visible.
    const visited = new Set<string>();
    const steps = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight / 30));
    await page.mouse.move(width / 2, 500);
    for (let step = 0; step < steps && !visited.has(groups.at(-1) ?? ''); step += 1) {
      await page.mouse.wheel(0, 30);
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
      const group = await current.innerText();
      if (visited.has(group)) continue;
      visited.add(group);
      await expect(current).toBeInViewport({ ratio: 0.99 });
    }
    expect([...visited]).toEqual(groups);

    // A link marks its own group, even one too short to reach the top of the window.
    for (const group of ['v0.2', 'v0.9', 'v0.3']) {
      await nav.getByRole('link', { name: group, exact: true }).click();
      await expect(current).toHaveText(group);
      await expect(page.locator(`[id="${group}"] a`).first()).toBeInViewport({ ratio: 1 });
      await page.waitForTimeout(150);
      await expect(current).toHaveText(group);
    }
    expectClean();
  });
}
