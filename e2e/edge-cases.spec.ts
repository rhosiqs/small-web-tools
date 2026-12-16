import { expect, test } from '@playwright/test';
import { fresh } from './helpers';

// Edge cases found in the December 2026 sweep: odd input must give a clear message, never a
// silent change, a frozen page or a misleading result.

test('a date that does not exist stays as typed and says so', async ({ page }) => {
  await fresh(page);
  await page.goto('/date');
  const start = page.getByRole('textbox', { name: 'Start date' });
  await start.fill('2025-02-30');
  await start.press('Tab');
  await expect(start).toHaveValue('2025-02-30');
  await expect(page.getByRole('alert')).toHaveText('Enter two valid dates.');
  await start.fill('0001-01-01');
  await start.press('Tab');
  await expect(start).toHaveValue('0001-01-01');
  await expect(page.getByText(/Monday, Jan 1, 1 →/)).toBeVisible();
});

test('a time that does not exist stays as typed and says so', async ({ page }) => {
  await fresh(page);
  await page.goto('/date');
  await page.getByRole('tab', { name: 'Between times' }).click();
  const start = page.getByRole('textbox', { name: 'Start time' });
  await start.fill('25:99');
  await start.press('Tab');
  await expect(start).toHaveValue('25:99');
  await expect(page.getByRole('alert')).toBeVisible();
});

test('Add or subtract explains an amount that is too large', async ({ page }) => {
  await fresh(page);
  await page.goto('/date');
  await page.getByRole('tab', { name: 'Add or subtract' }).click();
  await page.getByRole('textbox', { name: /amount/i }).fill('99999999');
  await expect(page.getByRole('alert')).toHaveText('Use an amount up to 100,000.');
});

test('a FASTA header never turns into bases', async ({ page }) => {
  await fresh(page);
  await page.goto('/dna');
  await page.getByRole('textbox', { name: 'Sequence' }).fill('>seq1 test\nATGAAA\n>seq2\nTTTGGG');
  await expect(page.getByText('2 FASTA sequences found. Only the first one is used.')).toBeVisible();
  await expect(page.getByText('TTT CAT', { exact: true })).toBeVisible();
});

test('a very long result shows its start and copies in full', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await fresh(page);
  await page.goto('/text');
  const text = '我們今天去公園。hello '.repeat(5000);
  await page.getByRole('textbox', { name: 'Text' }).fill(text);
  await page.getByRole('button', { name: 'UPPERCASE' }).click();
  await expect(page.getByText(/Showing the first 20,000 of 70,000 characters/)).toBeVisible();
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toHaveLength(70_000);
});

test('a damaged logo is refused instead of breaking the QR code', async ({ page }) => {
  await fresh(page);
  await page.goto('/qr');
  await page.getByRole('textbox', { name: 'Link or text' }).fill('x');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('not a png at all') });
  await expect(page.getByText('That file isn’t an image this browser can open.')).toBeVisible();
});

test('SVG to PNG keeps proportions when the size passes the limit', async ({ page }) => {
  await fresh(page);
  await page.goto('/svg-png');
  await page
    .getByRole('textbox', { name: 'SVG' })
    .fill(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100"/></svg>',
    );
  const width = page.getByRole('spinbutton', { name: 'Width' });
  await width.fill('100000');
  await width.press('Tab');
  await expect(width).toHaveValue('8192');
  await expect(page.getByRole('spinbutton', { name: 'Height' })).toHaveValue('4096');
});

test('a wheel with thousands of names still spins', async ({ page }) => {
  await fresh(page);
  await page.goto('/random');
  const names = Array.from({ length: 5000 }, (_, i) => `name ${i}`).join('\n');
  // Set the list in one go, as a paste would; typing 5,000 lines key by key is not the point here.
  await page
    .getByRole('textbox')
    .first()
    .evaluate((area, value) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(area, value);
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }, names);
  await expect(page.getByText('Entries · 5000')).toBeVisible();
  await page.getByRole('button', { name: 'Spin' }).click();
  await expect(page.getByText(/^name \d+$/).last()).toBeVisible({ timeout: 10_000 });
});

test('the password tool says why the last character set stays on', async ({ page }) => {
  await fresh(page);
  await page.goto('/password');
  for (const name of ['A–Z', 'a–z', '0–9']) await page.getByRole('checkbox', { name, exact: true }).uncheck();
  await page.getByRole('checkbox', { name: '!@#$%', exact: true }).click();
  await expect(page.getByText('Keep at least one kind of character.')).toBeVisible();
});

test('a damaged JPG is called damaged, not unsupported', async ({ page }) => {
  await fresh(page);
  await page.goto('/image-meta');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'photo.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from('definitely not a jpeg'),
    });
  await expect(page.getByText(/doesn’t look like a working JPG image/)).toBeVisible();
  await expect(page.getByText(/View only for/)).toHaveCount(0);
});
