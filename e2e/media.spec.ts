import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { fresh, watch } from './helpers';

// clip.webm: 3 s, 30 fps, VP9 with stereo Opus.
const CLIP = 'e2e/fixtures/clip.webm';

const open = async (page: Page, file = CLIP) => {
  await page.goto('/media');
  await page.locator('input[type=file]').first().setInputFiles(file);
  const timeline = page.getByRole('slider', { name: 'Playhead' });
  await expect(timeline).toBeVisible();
  return timeline;
};
const videoTime = (page: Page) => page.evaluate(() => document.querySelector('video')?.currentTime ?? -1);

/** How many columns of the canvas hold waveform colour well away from the centre line. */
const drawnColumns = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector('canvas') as HTMLCanvasElement;
    const { data, width, height } = (canvas.getContext('2d') as CanvasRenderingContext2D).getImageData(
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const lane = (height - 24) / 2;
    const row = Math.round(24 + lane / 2 - lane * 0.12);
    let count = 0;
    for (let x = 0; x < width; x += 1) if ((data[(row * width + x) * 4] as number) < 200) count += 1;
    return count / width;
  });

test('dragging the timeline moves the picture and the timecode', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  const timeline = await open(page);
  await expect(timeline).toHaveAttribute('aria-valuetext', '00:00:00:00');
  await expect.poll(() => drawnColumns(page)).toBeGreaterThan(0.3);
  // Without labels, the two channels of a stereo track look like two tracks.
  await expect(page.getByTitle('Left channel')).toHaveText('L');
  await expect(page.getByTitle('Right channel')).toHaveText('R');

  const box = (await timeline.boundingBox()) as { x: number; y: number; width: number; height: number };
  await page.mouse.move(box.x + 5, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 3, box.y + 60, { steps: 5 });
  await page.mouse.move(box.x + box.width / 2, box.y + 60, { steps: 5 });
  await expect(timeline).toHaveAttribute('aria-valuetext', /^00:00:01:1[45]$/);
  await expect.poll(() => videoTime(page)).toBeCloseTo(1.5, 1);
  await page.mouse.up();
  // Moving without the button pressed leaves the playhead alone.
  await page.mouse.move(box.x + box.width * 0.9, box.y + 60);
  await expect(timeline).toHaveAttribute('aria-valuetext', /^00:00:01:1[45]$/);
  expectClean();
});

test('keys and buttons step by frame, and play runs the timecode', async ({ page }) => {
  await fresh(page);
  const timeline = await open(page);
  await timeline.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(timeline).toHaveAttribute('aria-valuetext', '00:00:00:02');
  await page.getByRole('button', { name: 'Previous frame' }).click();
  await expect(timeline).toHaveAttribute('aria-valuetext', '00:00:00:01');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  // Using the rest of the tool must not interrupt playback.
  await page.getByRole('tab', { name: 'Remove tags' }).click();
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0.3);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('the timeline zooms, scrolls and follows the playhead', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  const timeline = await open(page);
  await expect.poll(() => drawnColumns(page)).toBeGreaterThan(0.3);
  const labels = timeline.locator('span[aria-hidden]');
  const box = (await timeline.boundingBox()) as { x: number; y: number; width: number; height: number };
  const middle = () => page.mouse.click(box.x + box.width / 2, box.y + 60);
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  const showAll = page.getByRole('button', { name: 'Show the whole file' });
  const all = await labels.allTextContents();

  // A short file opens whole, so there is nothing to zoom out to, and the button says so.
  await showAll.click({ force: true });
  await expect(page.getByText('The whole file is already in view.')).toBeVisible();

  // Zoomed in at the start: the middle of the timeline is now 0.75 s instead of 1.5 s.
  await zoomIn.click();
  await middle();
  await expect(timeline).toHaveAttribute('aria-valuetext', /^00:00:00:2[23]$/);
  expect(await labels.allTextContents()).not.toEqual(all);

  // Dragging the window in the overview to its end shows the last half.
  const strip = page.locator('[data-overview]');
  const over = (await strip.boundingBox()) as { x: number; y: number; width: number; height: number };
  await page.mouse.move(over.x + 10, over.y + 10);
  await page.mouse.down();
  await page.mouse.move(over.x + over.width, over.y + 10, { steps: 5 });
  await page.mouse.up();
  await expect(timeline).toHaveAttribute('aria-valuetext', /^00:00:00:2[23]$/);
  await middle();
  await expect(timeline).toHaveAttribute('aria-valuetext', /^00:00:02:0[678]$/);

  // Moving the playhead out of view brings the timeline along.
  await timeline.focus();
  await page.keyboard.press('Home');
  await expect(labels.first()).toHaveText('00:00:00:00');
  await page.keyboard.press('Space');
  await expect(labels.first()).not.toHaveText('00:00:00:00', { timeout: 10_000 });
  await page.keyboard.press('Space');

  await showAll.click();
  await expect.poll(() => labels.allTextContents()).toEqual(all);
  // Ctrl and the wheel zoom at the pointer, without zooming the page.
  await page.mouse.move(box.x + 1, box.y + 60);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(() => labels.allTextContents()).not.toEqual(all);
  await expect(labels.first()).toHaveText(/^00:00:00:[01]\d$/);
  expectClean();
});

test('the upload box goes away once a file is open, and files can still be dropped or added', async ({
  page,
}) => {
  await fresh(page);
  await page.goto('/media');
  await expect(page.getByText('Drop files here')).toBeVisible();
  await open(page);
  await expect(page.getByText('Drop files here')).toHaveCount(0);

  // A file added later opens at once.
  await page.locator('input[type=file]').first().setInputFiles('e2e/fixtures/mjpeg-pcm.avi');
  await expect(page.getByRole('heading', { name: 'mjpeg-pcm.avi' })).toBeVisible();

  const data = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['nothing'], 'broken.mp4'));
    return transfer;
  });
  await page.dispatchEvent('body', 'dragenter', { dataTransfer: data });
  await expect(page.getByText('Release to add 1 file')).toBeVisible();
  await page.dispatchEvent('body', 'drop', { dataTransfer: data });
  await expect(page.getByText('Release to add 1 file')).toHaveCount(0);
  await expect(page.getByText('broken.mp4 isn’t an audio or video file')).toBeVisible();
});

test('an AVI shows its waveform and the frame under the playhead', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  const timeline = await open(page, 'e2e/fixtures/mjpeg-pcm.avi');
  const picture = page.locator('main img');
  await expect(picture).toBeVisible();
  const first = await picture.getAttribute('src');
  await timeline.focus();
  await page.keyboard.press('End');
  await expect(picture).not.toHaveAttribute('src', first ?? '');
  // Browsers can't play AVI: the button says so instead of doing nothing.
  await page.getByRole('button', { name: 'Play', exact: true }).click({ force: true });
  await expect(page.getByText('This browser can’t play this file.')).toBeVisible();
  expectClean();
});

for (const theme of ['light', 'dark'] as const) {
  test(`an open file is accessible (${theme})`, async ({ page }) => {
    await fresh(page, 'en', theme);
    await open(page);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
  });
}
