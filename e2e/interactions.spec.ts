import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { fresh, watch } from './helpers';

// Reference tables: a click anywhere on a row uses that row, not only the first cell.
test('Number Converter rows are clickable across the whole row', async ({ page }) => {
  await fresh(page);
  await page.goto('/number');
  const row = page.locator('tbody tr').nth(12);
  await row.locator('td').last().click();
  await expect(page.locator('input').first()).toHaveValue('12');
});

test('Phred table rows are clickable across the whole row', async ({ page }) => {
  await fresh(page);
  await page.goto('/phred');
  const row = page.locator('tbody tr', { hasText: '0.001' });
  await row.locator('td').nth(2).click();
  await expect(row).toHaveClass(/bg-acs/);
  await expect(page.locator('input').first()).toHaveValue('30');
});

test('Password suggestions copy when the row is clicked', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await fresh(page);
  await page.goto('/password');
  const item = page.locator('li', { has: page.getByRole('button', { name: /copy/i }) }).first();
  const value = (await item.locator('span').first().innerText()).trim();
  await item.locator('span').first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);
});

test('Codon Table: a codon or an amino acid selects every synonymous codon', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/codon');
  await page.getByRole('button', { name: 'Codon GCA: Alanine' }).click();
  await expect(page).toHaveURL(/codon=GCA/);
  await expect(page.getByRole('heading', { name: 'Alanine' })).toBeVisible();
  // Each amino-acid label, including those whose run ends on the last row, selects that amino acid.
  for (const [label, first, name] of [
    ['Ser', 'UCU', 'Serine'],
    ['Tyr', 'UAU', 'Tyrosine'],
    ['Gly', 'GGU', 'Glycine'],
    ['Trp', 'UGG', 'Tryptophan'],
  ] as const) {
    await page
      .getByRole('button', { name: `Show every codon for ${name}` })
      .first()
      .click();
    await expect(page, label).toHaveURL(new RegExp(`codon=${first}`));
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  // Clicking the selected amino acid again clears the selection.
  await page.getByRole('button', { name: 'Show every codon for Tryptophan' }).click();
  await expect(page).not.toHaveURL(/codon=/);
  expectClean();
});

test('Home shows favourites only, with no recently used list', async ({ page }) => {
  await fresh(page);
  await page.goto('/qr');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Recently used' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('swt.recent'))).toBeNull();
});

test('Media File Tool reads AVI and edits it without re-encoding', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/media');
  await page.locator('input[type=file]').first().setInputFiles('e2e/fixtures/mjpeg-pcm.avi');
  await expect(page.getByText('320 × 240').first()).toBeVisible();
  await expect(page.getByText('MJPEG').first()).toBeVisible();

  await page.getByRole('tab', { name: 'Remove tags' }).click();
  await expect(page.getByText('private note')).toBeVisible();
  await page.getByRole('button', { name: 'Remove all tags' }).click();
  const [clean] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download' }).click(),
  ]);
  const bytes = readFileSync(await clean.path());
  expect(clean.suggestedFilename()).toMatch(/\.avi$/);
  expect(bytes.toString('latin1')).not.toContain('private note');

  await page.getByRole('tab', { name: 'Split audio and video' }).click();
  const [audio] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save' }).first().click(),
  ]);
  expect(audio.suggestedFilename()).toMatch(/-audio\.wav$/);
  expect(
    readFileSync(await audio.path())
      .subarray(0, 4)
      .toString(),
  ).toBe('RIFF');
  expectClean();
});

test('a static copy without the server says so instead of a generic error', async ({ page }) => {
  await fresh(page);
  await page.route('**/api/ip**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html></html>' }),
  );
  await page.goto('/ip');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByText('only works on the live site')).toBeVisible();
});

// Examples are greyed placeholders: inputs start empty, so typing never means deleting first,
// and nothing can be copied or downloaded until the person types their own content.
test('examples are placeholders, not prefilled values', async ({ page }) => {
  await fresh(page);
  await page.goto('/qr');
  const link = page.getByLabel('Link or text');
  await expect(link).toHaveValue('');
  await expect(link).toHaveAttribute('placeholder', /^https:/);
  await expect(page.getByRole('button', { name: 'Download PNG' })).toBeDisabled();
  await link.fill('https://example.com');
  await expect(page.getByRole('button', { name: 'Download PNG' })).toBeEnabled();
  await fresh(page, 'zh-TW');
  for (const path of ['/encode', '/text', '/words', '/markdown', '/mermaid', '/random']) {
    await page.goto(path);
    const box = page.locator('textarea').first();
    await expect(box, path).toHaveValue('');
    expect(await box.getAttribute('placeholder'), path).not.toMatch(/[\u4e00-\u9fff]/);
  }
});

// The site's own calendar replaces the browser's date picker; typing still works.
test('Date Calculator uses the site calendar, by mouse, keyboard or typing', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/date');
  const start = page.getByLabel('Start date');
  await start.fill('2026-01-05');
  const end = page.getByLabel('End date');
  await end.fill('2026-01-15');
  await expect(page.getByText('10 days').first()).toBeVisible();

  await page.getByRole('button', { name: 'Choose a date' }).first().click();
  await expect(page.getByText('January 2026')).toBeVisible();
  // Focus starts on the chosen day; three days right, one week down, Enter picks it.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(start).toHaveValue('2026-01-15');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Choose a date' }).first().click();
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: 'Monday, February 2, 2026' }).click();
  await expect(start).toHaveValue('2026-02-02');

  await start.fill('2026-02-30');
  await expect(start).toHaveAttribute('aria-invalid', 'true');
  await start.blur();
  await expect(start).toHaveValue('2026-02-02');
  expectClean();
});
