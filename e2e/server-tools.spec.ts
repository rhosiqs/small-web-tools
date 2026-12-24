import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { fresh, watch } from './helpers';

// Server-backed tools ask before sending anything, and work against a mocked API.
// Nothing here calls the real providers.

test('Currency asks first, then converts with live rates', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  let calls = 0;
  await page.route('**/api/rates', (route) => {
    calls += 1;
    return route.fulfill({
      json: {
        base: 'USD',
        updated: 1_765_843_200,
        rates: { USD: 1, EUR: 0.9, TWD: 32, JPY: 150, GBP: 0.8 },
        source: { name: 'ExchangeRate-API', url: 'https://www.exchangerate-api.com' },
      },
    });
  });
  await page.goto('/currency');
  await page.waitForLoadState('networkidle');
  expect(calls).toBe(0);
  await page.getByRole('button', { name: 'Allow and fetch' }).click();
  await expect.poll(() => calls).toBe(1);
  await expect(page.getByText('Using today’s rates')).toBeVisible();
  expectClean();
});

test('IP Lookup asks first and sends only the typed address', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  const asked: string[] = [];
  await page.route('**/api/ip**', (route) => {
    asked.push(new URL(route.request().url()).search);
    return route.fulfill({
      json: {
        ip: '8.8.8.8',
        version: 4,
        range: 'public',
        location: {
          city: 'Mountain View',
          country: 'United States',
          countryCode: 'US',
          latitude: 37.4,
          longitude: -122.1,
        },
        network: { asn: 15169, isp: 'Google LLC' },
        source: 'ipwho.is',
      },
    });
  });
  await page.goto('/ip');
  await page.getByRole('textbox').first().fill('8.8.8.8');
  await page.waitForTimeout(300);
  expect(asked).toEqual([]);
  await page.getByRole('button', { name: 'Allow and look up' }).click();
  await expect(page.getByText('Mountain View').first()).toBeVisible();
  expect(asked.every((query) => query.includes('8.8.8.8'))).toBe(true);
  // The map is a second opt-in: no OpenStreetMap frame until asked.
  await expect(page.locator('iframe')).toHaveCount(0);
  expectClean();
});

test('Privacy page turns a remembered permission off', async ({ page }) => {
  await fresh(page);
  await page.addInitScript(() => localStorage.setItem('swt.consent.rates', 'true'));
  await page.goto('/privacy');
  const row = page.getByRole('listitem').filter({ hasText: 'Currency Converter' });
  await expect(row.getByText('Allowed')).toBeVisible();
  await row.getByRole('button', { name: 'Turn off' }).click();
  await expect(row.getByText('Asks first')).toBeVisible();
  await page.getByRole('button', { name: 'Clear everything saved' }).click();
  await expect(page.getByText('Everything this site saved here is gone.')).toBeVisible();
});

test('Font Extractor explains an empty address instead of a dead button', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  const asked: string[] = [];
  await page.route('**/api/fonts**', (route) => {
    asked.push(new URL(route.request().url()).searchParams.get('url') ?? '');
    return route.fulfill({
      json: { page: 'https://stripe.com/', families: [], stylesheets: 1, truncated: false },
    });
  });
  await page.goto('/fonts');
  const allow = page.getByRole('button', { name: 'Allow and scan' });
  await expect(allow).toBeEnabled();
  await allow.click();
  await expect(page.getByText('Type a website address first')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Website address' })).toBeFocused();
  expect(asked).toEqual([]);

  await page.getByRole('textbox', { name: 'Website address' }).fill('stripe.com');
  await expect(page.getByText('Type a website address first')).toHaveCount(0);
  await allow.click();
  await expect.poll(() => asked).toEqual(['stripe.com']);
  expectClean();
});

test('Font Extractor previews a font through our server when its host refuses', async ({ page }) => {
  const { problems } = watch(page);
  await fresh(page);
  // Any real font: one of the site's own self-hosted files from the build.
  const file = readdirSync('dist/assets').find((name) => name.endsWith('.woff2'));
  const font = readFileSync(`dist/assets/${file}`);
  await page.route('**/api/fonts**', (route) =>
    route.fulfill({
      json: {
        page: 'https://brand.test/',
        families: [
          {
            family: 'Brand Sans',
            faces: [
              { weight: '400', style: 'normal', format: 'woff2', url: 'https://cdn.brand.test/brand.woff2' },
            ],
            roles: ['body'],
            hosts: ['cdn.brand.test'],
          },
        ],
        stylesheets: 1,
        truncated: false,
      },
    }),
  );
  // The font host refuses the browser (in real life: no CORS header), so the direct load fails.
  await page.route('https://cdn.brand.test/**', (route) => route.abort('accessdenied'));
  const proxied: string[] = [];
  await page.route('**/api/font-file**', (route) => {
    proxied.push(new URL(route.request().url()).searchParams.get('url') ?? '');
    return route.fulfill({ body: font, contentType: 'font/woff2' });
  });
  await page.goto('/fonts');
  await page.getByRole('textbox', { name: 'Website address' }).fill('brand.test');
  await page.getByRole('button', { name: 'Allow and scan' }).click();
  await expect(page.getByRole('heading', { name: 'Brand Sans' })).toBeVisible();
  await expect.poll(() => proxied).toEqual(['https://cdn.brand.test/brand.woff2']);
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.fonts].some((f) => f.family.includes('swt-preview') && f.status === 'loaded'),
      ),
    )
    .toBe(true);
  await expect(page.getByText('couldn’t be loaded for a preview')).toHaveCount(0);
  // The refused direct load is the only console error, as with a real CORS refusal.
  expect(problems.filter((problem) => !problem.includes('ERR_ACCESS_DENIED'))).toEqual([]);
});

test('Font Extractor previews with the file that holds the text, however late it is declared', async ({
  page,
}) => {
  const { expectClean } = watch(page);
  await fresh(page);
  const file = readdirSync('dist/assets').find((name) => name.endsWith('.woff2'));
  const font = readFileSync(`dist/assets/${file}`);
  // Like a self-hosted Chinese font: one style in many files, rare characters first, Latin last.
  const slice = (name: string, unicodeRange: string) => ({
    weight: '200 900',
    style: 'normal',
    format: 'woff2',
    url: `https://cdn.brand.test/${name}.woff2`,
    unicodeRange,
  });
  const rare = Array.from({ length: 20 }, (_, i) => slice(`rare${i}`, `U+${(0x3400 + i).toString(16)}`));
  await page.route('**/api/fonts**', (route) =>
    route.fulfill({
      json: {
        page: 'https://brand.test/',
        families: [
          {
            family: 'Brand Round TC',
            faces: [...rare, slice('han', 'U+5B57'), slice('latin', 'U+??')],
            roles: [],
            hosts: ['cdn.brand.test'],
          },
        ],
        stylesheets: 1,
        truncated: false,
      },
    }),
  );
  const loaded: string[] = [];
  await page.route('https://cdn.brand.test/**', (route) => {
    loaded.push(new URL(route.request().url()).pathname);
    return route.fulfill({
      body: font,
      contentType: 'font/woff2',
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  await page.goto('/fonts');
  await page.getByRole('textbox', { name: 'Website address' }).fill('brand.test');
  await page.getByRole('button', { name: 'Allow and scan' }).click();
  await expect(page.getByRole('heading', { name: '1 family on brand.test' })).toBeVisible();
  await expect.poll(() => loaded).toEqual(['/latin.woff2']);

  // The files open on demand, the one the preview uses first, each with its own download.
  const files = page.getByRole('list', { name: 'Files of Brand Round TC' });
  await expect(files).toHaveCount(0);
  await page.getByRole('button', { name: '22 files, split by character' }).click();
  await expect(files.getByRole('listitem')).toHaveCount(22);
  await expect(files.getByRole('listitem').first()).toContainText('latin.woff2');
  await expect(files.getByRole('listitem').first()).toContainText('In preview');
  const download = files.getByRole('link', { name: 'Download han.woff2' });
  await expect(download).toHaveAttribute('href', 'https://cdn.brand.test/han.woff2');
  await expect(download).toHaveAttribute('rel', 'noreferrer');
  expect(loaded).toEqual(['/latin.woff2']);

  const sample = page.getByRole('textbox', { name: 'Preview text' });
  await sample.fill('A字');
  await expect.poll(() => loaded).toEqual(['/latin.woff2', '/han.woff2']);
  await expect(files.getByRole('listitem').nth(1)).toContainText('han.woff2');
  await expect(page.getByText('doesn’t include some of these characters')).toHaveCount(0);
  await sample.fill('Aह');
  await expect(page.getByText('doesn’t include some of these characters')).toBeVisible();
  expect(loaded).toHaveLength(2);
  expectClean();
});
