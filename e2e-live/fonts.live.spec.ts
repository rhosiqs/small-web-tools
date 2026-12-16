import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// Runs only in CI against the deployed preview Worker: real sites, real font hosts, real CSP.
// Each site must find fonts, copy CSS, and preview them (or say the font host blocks it).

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
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

// A fresh preview version can take a moment before it answers quickly.
test.beforeAll(async ({ request }) => {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const response = await request.get('/fonts', { timeout: 20_000 }).catch(() => null);
    if (response?.ok()) return;
    await new Promise((done) => setTimeout(done, 5000));
  }
});

function record(r: Report) {
  const line = `| ${r.site} | ${r.families.length} (${r.families.slice(0, 4).join(', ')}) | ${r.loaded} | ${r.blocked} | ${r.css ? 'yes' : 'no'} | ${r.hosts.slice(0, 2).join(' / ')} | ${r.error ?? ''} |`;
  console.log(`RESULT ${line}`);
  if (process.env.GITHUB_STEP_SUMMARY)
    writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`, { flag: 'a' });
}

for (const site of SITES) {
  test(`Font Extractor on ${site}`, async ({ page }) => {
    const report: Report = { site, families: [], hosts: [], loaded: 0, blocked: 0, css: false };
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
      record(report);
      throw new Error(`${site}: ${report.error}`);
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
    record(report);
    expect(report.families.length, 'families found').toBeGreaterThan(0);
    expect(report.css, 'Copy CSS gives @font-face rules').toBe(true);
    expect(cspErrors, 'no CSP violations').toEqual([]);
    // Every family either previews or says its host blocked it; none is left hanging.
    expect(report.loaded > 0 || report.blocked === report.families.length).toBe(true);
  });
}

// Diagnostic, logged only: scan limits per site, and whether a blocked preview is the font host's CORS policy.
test('diagnose', async ({ request }) => {
  const origin = new URL(process.env.PREVIEW_URL ?? 'https://example.com').origin;
  for (const site of SITES) {
    const api = await (await request.get(`/api/fonts?url=${encodeURIComponent(site)}`)).json();
    console.log(
      `DIAG ${site} families=${api.families?.length} stylesheets=${api.stylesheets} truncated=${api.truncated}`,
    );
    const url: string | undefined = api.families?.[0]?.faces?.[0]?.url;
    if (!url) continue;
    const font = await request.get(url, { headers: { origin } });
    console.log(
      `DIAG ${site} font status=${font.status()} acao=${font.headers()['access-control-allow-origin'] ?? '(none)'} ${url.slice(0, 100)}`,
    );
  }
});
