import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// Runs only in CI against the deployed preview Worker: real sites, real font hosts, real CSP.
// Each site reports what it found; the run fails only if no site yields a working preview.

const SITES = [
  'stripe.com',
  'github.com',
  // Sites that load Google Fonts (fonts.googleapis.com / fonts.gstatic.com).
  'm3.material.io',
  'fonts.google.com',
  'web.dev',
];

interface Report {
  site: string;
  families: string[];
  hosts: string[];
  loaded: number;
  blocked: number;
  css: boolean;
  error?: string;
}
const reports: Report[] = [];

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

for (const site of SITES) {
  test(`Font Extractor on ${site}`, async ({ page }) => {
    const report: Report = { site, families: [], hosts: [], loaded: 0, blocked: 0, css: false };
    reports.push(report);
    const cspErrors: string[] = [];
    page.on('console', (message) => {
      if (/Content Security Policy/i.test(message.text())) cspErrors.push(message.text());
    });
    await page.goto('/fonts');
    await page.getByRole('textbox', { name: 'Website address' }).fill(site);
    await page.getByRole('button', { name: 'Allow and scan' }).click();
    // While scanning the button reads "Scanning…"; it returns to "Scan fonts" when done.
    await expect(page.getByRole('button', { name: 'Scan fonts' })).toBeVisible({ timeout: 45_000 });
    const failure = page.locator('[role="alert"]');
    if (await failure.count()) {
      report.error = (await failure.first().innerText()).slice(0, 200);
      return;
    }
    const rows = page.locator('main li');
    report.families = await rows.locator('h3').allInnerTexts();
    // Give every preview time to load or fail.
    await page.waitForTimeout(6000);
    const fonts = await page.evaluate(() =>
      [...document.fonts].filter((face) => face.family.includes('swt-preview')).map((face) => face.status),
    );
    report.loaded = fonts.filter((status) => status === 'loaded').length;
    report.blocked = await page.getByText('Preview blocked', { exact: false }).count();
    report.hosts = (await rows.locator('div.truncate.text-mu').allInnerTexts()).slice(0, 6);
    if (report.families.length) {
      await page.getByRole('button', { name: 'Copy CSS' }).click();
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      report.css = copied.includes('@font-face');
    }
    if (cspErrors.length) report.error = `CSP: ${cspErrors[0]?.slice(0, 200)}`;
  });
}

test.afterAll(() => {
  const lines = reports.map(
    (r) =>
      `| ${r.site} | ${r.families.length} (${r.families.slice(0, 4).join(', ')}) | ${r.loaded} | ${r.blocked} | ${r.css ? 'yes' : 'no'} | ${r.hosts.slice(0, 2).join(' / ')} | ${r.error ?? ''} |`,
  );
  const table = [
    '| Site | Families | Previews loaded | Previews blocked | Copy CSS | Source | Error |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...lines,
  ].join('\n');
  console.log(table);
  if (process.env.GITHUB_STEP_SUMMARY)
    writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`, { flag: 'a' });
  expect(reports.some((r) => r.families.length > 0 && r.loaded > 0 && r.css)).toBe(true);
});

// Diagnostic: how sites that come back empty declare their fonts (logged, never fails).
test('diagnose font declarations', async ({ request }) => {
  for (const site of ['https://github.com/', 'https://stripe.com/']) {
    const html = await (await request.get(site, { headers: { accept: 'text/html' } })).text();
    const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
    const sheets = links.filter((l) => /rel=["']?stylesheet/i.test(l));
    const preloads = links.filter((l) => /as=["']?font/i.test(l));
    console.log(`DIAG ${site} html=${html.length} sheets=${sheets.length} fontPreloads=${preloads.length}`);
    for (const p of preloads.slice(0, 5)) console.log(`DIAG preload ${p.slice(0, 220)}`);
    let index = 0;
    for (const link of sheets) {
      index += 1;
      const href = /href=["']([^"']+)/i.exec(link)?.[1];
      if (!href) continue;
      const url = new URL(href, site).toString();
      const css = await (await request.get(url)).text().catch(() => '');
      const faces = (css.match(/@font-face/g) ?? []).length;
      console.log(`DIAG sheet#${index} bytes=${css.length} faces=${faces} ${url.slice(0, 140)}`);
    }
    for (const site2 of [site]) {
      const api = await request.get(`/api/fonts?url=${encodeURIComponent(site2)}`);
      console.log(`DIAG api ${site2} ${(await api.text()).slice(0, 600)}`);
    }
  }
  const font = await request
    .get('https://b.stripecdn.com/', { headers: { origin: process.env.PREVIEW_URL ?? '' } })
    .catch(() => null);
  console.log(`DIAG stripecdn root status=${font?.status()}`);
});
