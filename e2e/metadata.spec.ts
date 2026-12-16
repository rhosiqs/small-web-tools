import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import ExifReader from 'exifreader';
import { strFromU8, unzipSync } from 'fflate';
import { docxFixture, pdfFixture } from '../src/tools/doc-meta/fixtures';
import { fresh, watch } from './helpers';

// The cleaning tools must actually remove what they say they remove, checked by reading
// the downloaded file outside the browser.

test('Image Metadata removes location but keeps the camera', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/image-meta');
  await page.locator('input[type=file]').first().setInputFiles('e2e/fixtures/gps.jpg');
  await expect(page.getByText('Pixel Phone').first()).toBeVisible();
  await expect(page.getByRole('img', { name: /Histogram/ })).toBeVisible();
  await expect(page.getByText(/Crushed blacks .* Blown highlights/)).toBeVisible();
  await page.getByRole('button', { name: 'Remove private info' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download clean copy' }).click(),
  ]);
  const tags = ExifReader.load(readFileSync(await download.path()));
  expect(tags.GPSLatitude).toBeUndefined();
  expect(tags.GPSLongitude).toBeUndefined();
  expect(tags.Make?.description).toBe('Pixel Phone');
  expectClean();
});

test('Documents Metadata removes people from Word files and PDFs', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/doc-meta');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles([
      { name: 'report.docx', mimeType: 'application/octet-stream', buffer: Buffer.from(docxFixture()) },
      {
        name: 'paper.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from(pdfFixture({ author: 'Alex Chen' })),
      },
    ]);
  await expect(page.getByText('Alex Chen').first()).toBeVisible();

  await page
    .getByRole('button', { name: /report\.docx/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Remove private info' }).click();
  let [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download clean copy' }).click(),
  ]);
  const files = unzipSync(readFileSync(await download.path()));
  const core = strFromU8(files['docProps/core.xml'] as Uint8Array);
  const app = strFromU8(files['docProps/app.xml'] as Uint8Array);
  expect(core).not.toContain('Alex Chen');
  expect(core).not.toContain('Mei Lin');
  expect(app).not.toContain('Small Web Tools Ltd');
  expect(core).toContain('Q4 report');
  expect(core.match(/<\?xml/g)).toHaveLength(1);

  await page
    .getByRole('button', { name: /paper\.pdf/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Remove private info' }).click();
  [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download clean copy' }).click(),
  ]);
  const pdf = readFileSync(await download.path()).toString('latin1');
  expect(pdf).not.toContain('Alex Chen');
  expect(pdf.startsWith('%PDF-')).toBe(true);
  expectClean();
});

test('Image Metadata reads camera RAW files and shows their preview', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/image-meta');
  await page.locator('input[type=file]').first().setInputFiles('src/tools/image-meta/fixtures/raw/canon.cr3');
  await expect(page.getByText('Canon EOS R6').first()).toBeVisible();
  await expect(page.getByText('012345678901')).toBeVisible();
  await expect(page.getByText(/private details? found|private/i).first()).toBeVisible();
  await expect(page.getByText('Nothing private')).toHaveCount(0);
  const preview = page.locator('img').first();
  await expect.poll(() => preview.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBe(320);
  await expect(page.getByRole('img', { name: /Histogram/ })).toBeVisible();
  await expect(page.getByText('From the embedded preview')).toBeVisible();
  await expect(page.getByText('12,345')).toBeVisible();
  expectClean();
});

test('Image Metadata never calls an unreadable file safe', async ({ page }) => {
  await fresh(page);
  await page.goto('/image-meta');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'IMG_0001.CR3',
      mimeType: 'application/octet-stream',
      buffer: Buffer.alloc(4096, 7),
    });
  await expect(page.getByText('Couldn’t read this file’s details')).toHaveCount(2);
  await expect(page.getByText('Couldn’t read', { exact: true })).toBeVisible();
  await expect(page.getByText('Nothing private')).toHaveCount(0);
});
