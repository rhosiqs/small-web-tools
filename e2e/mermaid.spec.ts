import { expect, type Page, test } from '@playwright/test';
import { fresh, watch } from './helpers';

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** Ways a diagram can name an outside file. The last escapes the address so that no text search finds it. */
const OUTSIDE = {
  'image node':
    'flowchart LR\n  A@{ img: "https://outside.test/a.png", label: "x", w: 60, h: 60 }\n  A --> B',
  'CSS in the settings':
    '%%{init: {"themeCSS": ".node rect { background-image: url(https://outside.test/b.png) }"}}%%\nflowchart LR\n  A --> B',
  'HTML label':
    '%%{init: {"htmlLabels": true, "flowchart": {"htmlLabels": true}}}%%\nflowchart LR\n  A["x <img src=https://outside.test/c.png>"] --> B',
  'escaped address':
    'flowchart LR\n  A@{ img: "\\x68ttps:\\x2f\\x2foutside.test/d.png", label: "x", w: 60, h: 60 }\n  A --> B',
};

async function outsideRequests(page: Page) {
  const seen: string[] = [];
  await page.route('https://outside.test/**', (route) => {
    seen.push(route.request().url());
    return route.fulfill({ contentType: 'image/png', body: PIXEL });
  });
  return seen;
}

for (const [name, source] of Object.entries(OUTSIDE)) {
  test(`Mermaid: outside images load only when allowed (${name})`, async ({ page }) => {
    const seen = await outsideRequests(page);
    const notice = page.getByText(/Images blocked|uses images from other sites/);
    await fresh(page);
    await page.goto('/mermaid');
    await page.getByLabel('Source', { exact: true }).fill(source);
    await expect(notice).toBeVisible();
    // A reload draws the saved diagram again, also without asking other sites.
    await page.reload();
    await expect(notice).toBeVisible();
    expect(seen).toEqual([]);

    await page.getByLabel('Load outside images').check();
    await expect.poll(() => seen.length).toBeGreaterThan(0);
    await expect(page.getByText('Rendered on this device')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Diagram' })).toBeVisible();
  });
}

test('Mermaid: draws, reports errors and exports from its frame', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/mermaid');
  const box = page.getByLabel('Source', { exact: true });
  const diagram = page.getByRole('img', { name: 'Diagram' });
  await box.fill('flowchart LR\n  A[Start] --> B[End]');
  await expect(page.getByText('Rendered on this device')).toBeVisible();
  await expect.poll(() => diagram.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(50);
  for (const [button, type] of [
    ['Download SVG', 'svg'],
    ['Download PNG', 'png'],
  ] as const) {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: button }).click();
    expect((await download).suggestedFilename()).toBe(`diagram.${type}`);
  }
  await box.fill('flowchart LR\n  A[Start --> B');
  await expect(page.getByRole('alert')).toContainText('Line 2');
  await expect(page.getByText('Showing last good version')).toBeVisible();
  // Leaving the page removes the frame.
  await expect(page.locator('iframe')).toHaveCount(1);
  await page.getByRole('link', { name: 'Small Web Tools' }).first().click();
  await expect(page.locator('iframe')).toHaveCount(0);
  expectClean();
});
