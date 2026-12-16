import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, type Page, test } from '@playwright/test';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { fresh } from './helpers';

// Every QR style and barcode format the generator offers must decode with an independent
// reader (zxing), from the exact PNG a person downloads.
const require = createRequire(import.meta.url);
prepareZXingModule({
  overrides: { wasmBinary: readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm')).buffer },
});

async function decode(page: Page): Promise<string[]> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PNG' }).click(),
  ]);
  const bytes = readFileSync(await download.path());
  const results = await readBarcodes(new Blob([bytes], { type: 'image/png' }), { tryHarder: false });
  return results.map((result) => result.text);
}

test.beforeEach(async ({ page }) => {
  await fresh(page);
});

test('every QR style scans, with and without a logo', async ({ page }) => {
  await page.goto('/qr');
  const link = 'https://example.com/menu';
  await page.getByLabel('Link or text').fill(link);
  for (const style of ['Classic', 'Soft', 'Dots', 'Branded']) {
    await page.getByRole('button', { name: style, exact: true }).first().click();
    expect(await decode(page), style).toEqual([link]);
  }
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'logo.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" rx="3" fill="#C2410C"/></svg>',
      ),
    });
  await page.getByLabel(/Logo size/).fill('30');
  for (const style of ['Branded', 'Dots']) {
    await page.getByRole('button', { name: style, exact: true }).first().click();
    expect(await decode(page), `${style} with logo`).toEqual([link]);
  }
});

test('Wi-Fi codes escape special characters', async ({ page }) => {
  await page.goto('/qr');
  await page.getByRole('radio', { name: 'Wi-Fi' }).click();
  await page.getByLabel('Network name').fill('Cafe;Guest');
  await page.getByLabel('Password').fill('sunny;morning:42');
  const [text] = await decode(page);
  expect(text).toContain('S:Cafe\\;Guest;');
  expect(text).toContain('P:sunny\\;morning\\:42;');
});

test('every barcode format scans', async ({ page }) => {
  await page.goto('/qr?mode=barcode');
  const cases: [string, string][] = [
    ['code128', 'SWT-2026-0001'],
    ['ean13', '4006381333931'],
    ['ean8', '96385074'],
    ['upca', '036000291452'],
    ['code39', 'ABC-123'],
    ['itf', '12345678'],
  ];
  for (const [format, value] of cases) {
    await page.getByLabel('Format').selectOption(format);
    await page.getByLabel('Value', { exact: true }).fill(value);
    await expect(page.getByRole('button', { name: 'Download PNG' })).toBeEnabled();
    const [text = ''] = await decode(page);
    // Scanners commonly report UPC-A as its EAN-13 form, with a leading 0.
    expect(format === 'upca' ? text.replace(/^0(?=\d{12}$)/, '') : text, format).toBe(value);
  }
});

test('the scanner reads a downloaded code', async ({ page }) => {
  await page.goto('/qr');
  const link = 'https://example.com/menu';
  await page.getByLabel('Link or text').fill(link);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PNG' }).click(),
  ]);
  const file = await download.path();
  await page.goto('/scan?mode=image');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'code.png',
      mimeType: 'image/png',
      buffer: readFileSync(file),
    });
  await expect(page.getByText(link)).toBeVisible();
});

test('one field takes links and text; bare domains open as https', async ({ page }) => {
  await page.goto('/qr');
  const field = page.getByLabel('Link or text');
  await field.fill('example.com/menu');
  await expect(page.getByText('Scanning opens https://example.com/menu')).toBeVisible();
  expect(await decode(page)).toEqual(['https://example.com/menu']);
  await field.fill('Table 12, ask for the daily special');
  expect(await decode(page)).toEqual(['Table 12, ask for the daily special']);
});

test('a Link saved by an older build moves into the merged field', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'swt.qr.content',
      JSON.stringify({
        type: 'link',
        link: 'https://shop.example/menu',
        text: '',
        ssid: '',
        password: '',
        security: 'WPA',
        hidden: false,
        email: '',
        subject: '',
        phone: '',
      }),
    );
  });
  await page.goto('/qr');
  await expect(page.getByLabel('Link or text')).toHaveValue('https://shop.example/menu');
  expect(await decode(page)).toEqual(['https://shop.example/menu']);
});
