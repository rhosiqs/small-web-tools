import { expect, test } from '@playwright/test';
import { LEGACY_SLUGS, legacyHashTarget } from '../src/shared/legacy';

// Old hash links (#tool-qrcode) are handled in the browser; the target page must keep the
// mode in its URL, which proves the route accepts it. Path redirects (/home/...) are tested
// in the Worker's unit tests.
for (const slug of LEGACY_SLUGS) {
  test(`#tool-${slug} lands on its new page`, async ({ page }) => {
    const target = legacyHashTarget(`#tool-${slug}`);
    expect(target).not.toBeNull();
    await page.goto(`/#tool-${slug}`);
    await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === target);
  });
}
