import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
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

test('Phred scale marker can be dragged and moved with the keyboard', async ({ page }) => {
  await fresh(page);
  await page.goto('/phred');
  const input = page.locator('input').first();
  const slider = page.getByRole('slider');
  await expect(input).toHaveValue('');
  const box = (await slider.boundingBox())!;
  // The slider reaches 12px past each end of the bar.
  const at = (q: number) => box.x + 12 + ((box.width - 24) * q) / 60;
  const y = box.y + box.height / 2;
  await page.mouse.move(at(30), y);
  await page.mouse.down();
  await page.mouse.move(at(25), y, { steps: 4 });
  await expect(input).toHaveValue('25');
  await page.mouse.move(at(20), y, { steps: 4 });
  await page.mouse.up();
  await expect(input).toHaveValue('20');
  await expect(page.locator('dl')).toContainText('99%');
  await expect(page.locator('tbody tr', { hasText: '0.01' }).first()).toHaveClass(/bg-acs/);

  await page.mouse.click(at(60), y);
  await expect(input).toHaveValue('60');
  await slider.press('ArrowLeft');
  await expect(input).toHaveValue('59');
  await slider.press('Home');
  await expect(input).toHaveValue('0');
});

test('Passwords start hidden, copy while hidden and show on request', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await fresh(page);
  await page.goto('/password');
  const output = page.locator('output');
  const item = page.locator('li', { has: page.getByRole('button', { name: /copy/i }) }).first();
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await expect(output).toContainText('•'.repeat(20));

  // A click anywhere on a suggestion's row copies it, without the password being on the page.
  await item.locator('span').first().click();
  const suggestion = await clipboard();
  expect(suggestion).toHaveLength(20);
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect.poll(clipboard).not.toBe(suggestion);
  const password = await clipboard();
  const html = await page.content();
  for (const secret of [password, suggestion]) {
    const escaped = await page.evaluate((text) => {
      const node = document.createElement('p');
      node.title = text;
      node.textContent = text;
      return [node.innerHTML, node.title];
    }, secret);
    for (const form of escaped) expect(html).not.toContain(form);
  }

  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(output).toHaveText(password);
  await expect(item.locator('span').first()).toHaveText(suggestion);
  await page.reload();
  await expect(output).toContainText('•');
});

test('Random Picker imports lists from text, CSV and Excel files', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/random');
  const list = page.getByRole('textbox', { name: /^Entries/ });
  const input = page.locator('input[type=file]');
  await expect(page.getByText('CSV, TSV, XLSX')).toBeVisible();
  await input.setInputFiles({
    name: 'names.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Amy\r\nBen\n'),
  });
  await expect(list).toHaveValue('Amy\nBen');
  await expect(page.getByLabel('Column')).toHaveCount(0);

  // A table: the name column is found, another one can be chosen, and the old list can come back.
  const csv = 'No.,Name,Team\n1,Chloe,Red\n2,Diego,Blue\n';
  await input.setInputFiles({ name: 'team.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(list).toHaveValue('Chloe\nDiego');
  await page.getByLabel('Column').selectOption('Team');
  await expect(list).toHaveValue('Red\nBlue');
  await page.getByLabel('First row is a title').uncheck();
  await expect(list).toHaveValue('Team\nRed\nBlue');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(list).toHaveValue('Amy\nBen');
  await expect(page.getByLabel('Column')).toHaveCount(0);

  const xlsx = zipSync({
    'xl/workbook.xml': strToU8(
      '<workbook xmlns:r="r"><sheets><sheet name="A" r:id="r1"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
    ),
    'xl/sharedStrings.xml': strToU8('<sst><si><t>王小明</t></si><si><t>林志明</t></si></sst>'),
    'xl/worksheets/sheet1.xml': strToU8(
      '<worksheet><sheetData><row><c r="A1" t="s"><v>0</v></c></row><row><c r="A2" t="s"><v>1</v></c></row></sheetData></worksheet>',
    ),
  });
  await input.setInputFiles({ name: 'class.xlsx', mimeType: '', buffer: Buffer.from(xlsx) });
  await expect(list).toHaveValue('王小明\n林志明');

  // A file it cannot use says so and leaves the list alone.
  await input.setInputFiles({
    name: 'photo.csv',
    mimeType: '',
    buffer: readFileSync('e2e/fixtures/gps.jpg'),
  });
  await expect(page.getByRole('alert')).toContainText('That file can’t be read.');
  await expect(list).toHaveValue('王小明\n林志明');
  expectClean();
});

test('Random Picker copies the shuffled entries without a title or numbers', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await fresh(page);
  await page.goto('/random');
  await page.getByRole('textbox', { name: /^Entries/ }).fill('Amy\nBen\nChloe');
  await page.getByRole('tab', { name: 'Shuffle & groups' }).click();
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const shown = () => page.locator('section ol li span:last-child').allTextContents();

  await page.getByRole('button', { name: 'Copy' }).click();
  await expect.poll(clipboard).toBe((await shown()).join('\n'));

  // Groups keep their titles, or the pasted text would not show where one ends.
  await page.getByLabel('Split into').selectOption('2');
  const [first, second, third] = await shown();
  await page.getByRole('button', { name: /^(Copy|Copied)/ }).click();
  await expect.poll(clipboard).toBe(`Group 1\n${first}\n${second}\n\nGroup 2\n${third}`);
});

test('Random Picker imports a dropped file', async ({ page }) => {
  await fresh(page);
  await page.goto('/random');
  const list = page.getByRole('textbox', { name: /^Entries/ });
  await list.evaluate((area) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['Ella\nFarah'], 'names.txt'));
    for (const type of ['dragover', 'drop'])
      area.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));
  });
  await expect(list).toHaveValue('Ella\nFarah');
});

test('Random Picker announces the picked entry in a large popup', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/random');
  const list = page.getByRole('textbox', { name: /^Entries/ });
  const spin = page.getByRole('button', { name: 'Spin', exact: true });
  const popup = page.getByRole('dialog', { name: 'The wheel picked' });
  await list.fill('Ella\nElla\nElla');

  // It opens when the wheel stops, not before, and is large.
  await spin.click();
  await expect(page.getByRole('button', { name: 'Spinning…' })).toBeVisible();
  await expect(popup).toHaveCount(0);
  await expect(popup).toBeVisible({ timeout: 8000 });
  await expect(popup.getByText('Ella', { exact: true })).toBeVisible();
  expect((await popup.boundingBox())!.width).toBeGreaterThan(600);
  const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);

  // Closing keeps the entry and gives the focus back to the button.
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  await expect(spin).toBeFocused();
  await expect(list).toHaveValue('Ella\nElla\nElla');

  // The entry can be removed from the popup.
  await spin.click();
  await popup.getByRole('button', { name: 'Remove from list' }).click({ timeout: 8000 });
  await expect(popup).toHaveCount(0);
  await expect(list).toHaveValue('Ella\nElla');

  // With automatic removal it is already gone, and the wheel keeps its slices until the popup closes.
  await page.getByRole('checkbox', { name: 'Remove the winner after each spin' }).check();
  await spin.click();
  await expect(popup).toBeVisible({ timeout: 8000 });
  await expect(list).toHaveValue('Ella');
  await expect(popup.getByRole('button', { name: 'Remove from list' })).toHaveCount(0);
  await expect(page.locator('svg[aria-label="Wheel with 2 entries"]')).toBeVisible();
  await popup.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('img', { name: 'Wheel with 1 entries' })).toBeVisible();
  expectClean();
});

test('Random Picker wheel labels are large and stay inside their slices', async ({ page }) => {
  await fresh(page);
  await page.goto('/random');
  const list = page.getByRole('textbox', { name: /^Entries/ });
  const labels = page.locator('svg[aria-label^="Wheel with"] text');
  const measure = () =>
    labels.evaluateAll((nodes) =>
      nodes.map((node) => {
        const text = node as SVGTextElement;
        const scale = text.ownerSVGElement!.getScreenCTM()!.a;
        const width = text.getComputedTextLength();
        const middle = Math.hypot(Number(text.getAttribute('x')), Number(text.getAttribute('y')));
        const pixels = Number.parseFloat(getComputedStyle(text).fontSize) * scale;
        return { pixels, inner: middle - width / 2, outer: middle + width / 2 };
      }),
    );
  const mixed = [
    '🎁禮券！！',
    ...Array(10).fill('🤹'),
    'WWWWWWWWWW',
    '🍧雪碧！！',
    'OQOQOQOQOQ',
    ...Array(9).fill('🤹'),
  ];
  for (const entries of [
    mixed,
    ['Amy', 'Ben', 'Christopher', '陳小華'],
    Array(40).fill('一二三四五六七八'),
  ]) {
    await list.fill(entries.join('\n'));
    await expect(labels).toHaveCount(entries.length);
    for (const { pixels, inner, outer } of await measure()) {
      expect(pixels).toBeGreaterThan(13);
      expect(inner).toBeGreaterThan(14);
      expect(outer).toBeLessThan(104);
    }
  }
  await list.fill(mixed.join('\n'));
  await expect(labels).toHaveCount(mixed.length);
  expect((await measure())[1]!.pixels).toBeGreaterThan(28);
});

test('Random Picker popup keeps its buttons in view for a very long entry', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await fresh(page);
  await page.goto('/random');
  const long = 'a very long entry '.repeat(200).trim();
  await page.getByRole('textbox', { name: /^Entries/ }).fill(`${long}\n${long}`);
  await page.getByRole('button', { name: 'Spin', exact: true }).click();
  const popup = page.getByRole('dialog', { name: 'The wheel picked' });
  await expect(popup.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
});

test('Markdown editor shows caret position, words, characters and lines', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/markdown');
  const editor = page.getByRole('textbox', { name: 'Markdown source' });
  await expect(page.getByText('0 words')).toBeVisible();
  await editor.fill('# 週會\n\n- [x] done 👍🏽\n');
  for (const text of ['4 words', '19 characters', '4 lines', 'Ln 4, Col 1'])
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Shift+End');
  await expect(page.getByText('Ln 3, Col 1')).toBeVisible();
  await expect(page.getByText('(12 selected)')).toBeVisible();

  // Unticking a task in the source unticks it in the preview.
  const box = page.getByRole('checkbox', { name: /done/ });
  await expect(box).toBeChecked();
  await editor.fill('- [ ] done');
  await expect(box).not.toBeChecked();

  // An opened file starts at the top, whatever its line endings.
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'a.md', mimeType: 'text/markdown', buffer: Buffer.from('one\r\ntwo\r\n') });
  for (const text of ['Ln 1, Col 1', '2 words', '8 characters', '3 lines'])
    await expect(page.getByText(text, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Code to image' }).click();
  await page.getByRole('textbox', { name: 'Code' }).fill('let a = 1;\nlet b = 2;');
  await expect(page.getByText('2 lines', { exact: true })).toBeVisible();
  expectClean();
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
  // An impossible date stays as typed, with a message, so it can be fixed rather than lost.
  await expect(start).toHaveValue('2026-02-30');
  await expect(page.getByRole('alert')).toHaveText('Enter two valid dates.');
  expectClean();
});

test('custom colours use the site colour picker, not the system dialog', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/qr');
  await expect(page.locator('input[type="color"]')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Link or text' }).fill('example.com');
  const trigger = page.getByRole('button', { name: 'Custom colour' }).first();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Custom colour' });
  await expect(dialog).toBeVisible();
  const hex = dialog.getByRole('textbox', { name: 'Hex colour' });
  await hex.fill('#123456');
  await expect(trigger.locator('span').first()).toHaveCSS('background-color', 'rgb(18, 52, 86)');
  // Keyboard on the colour area changes the colour too.
  await dialog.getByRole('slider', { name: 'Saturation and brightness' }).focus();
  await page.keyboard.press('ArrowUp');
  await expect(hex).not.toHaveValue('#123456');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await page.goto('/svg-png');
  await expect(page.locator('input[type="color"]')).toHaveCount(0);
  expectClean();
});

for (const theme of ['light', 'dark'] as const) {
  test(`colour picker passes axe when open (${theme})`, async ({ page }) => {
    await fresh(page, 'zh-TW', theme);
    await page.goto('/qr');
    await page.locator('button[aria-haspopup="dialog"]').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      axe.violations.map(
        (v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html}`).join(', ')}`,
      ),
    ).toEqual([]);
  });
}

test('the colour picker stays inside a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fresh(page);
  await page.goto('/qr');
  const trigger = page.getByRole('button', { name: 'Custom colour' }).first();
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  const box = await page.getByRole('dialog').boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('Color Converter checks contrast against any background, with swap', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/color');
  await page.getByRole('textbox', { name: 'Colour', exact: true }).fill('#777777');
  const row = (name: string) => page.getByRole('row', { name: new RegExp(`^${name}`) });
  await expect(page.getByText('4.47 : 1')).toBeVisible();
  await expect(row('Normal text').getByText('Fail')).toHaveCount(2);
  await expect(row('Large text').getByText('Pass')).toHaveCount(1);
  await expect(row('Icons and borders').getByText('Pass')).toHaveCount(1);

  await page.getByRole('button', { name: 'Use #000000 as the background' }).click();
  await expect(page.getByText('4.68 : 1')).toBeVisible();
  await expect(row('Normal text').getByText('Pass')).toHaveCount(1);

  await page.getByRole('button', { name: /^Background #/ }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Hex colour' }).fill('#FFFFFF');
  await page.keyboard.press('Escape');
  await expect(page.getByText('4.47 : 1')).toBeVisible();

  await page.getByRole('button', { name: 'Swap' }).click();
  await expect(page.getByRole('textbox', { name: 'Colour', exact: true })).toHaveValue('#FFFFFF');
  await expect(page.getByRole('button', { name: /^Background #/ })).toContainText('#777777');
  await expect(page.getByText('4.47 : 1')).toBeVisible();
  expectClean();
});

test('hex typed into the wrong tool gets a one-click hint to the right one', async ({ page }) => {
  const { expectClean } = watch(page);
  await fresh(page);
  await page.goto('/number');
  const number = page.getByRole('textbox', { name: 'Number' });
  await number.fill('Hi');
  await page.getByRole('button', { name: 'Turn the text into hex bytes' }).click();
  await expect(page).toHaveURL(/\/encode\?mode=hex/);
  await expect(page.getByLabel('Plain text')).toHaveValue('Hi');
  await expect(page.locator('output')).toHaveText('48 69');

  await page.getByLabel('Plain text').fill('255');
  await expect(page.getByText('Encoding treats “255” as text')).toBeVisible();
  await page.getByRole('button', { name: 'Convert it as a number' }).click();
  await expect(page).toHaveURL(/\/number$/);
  await expect(number).toHaveValue('255');
  await expect(page.getByText('FF', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'HEX', exact: true }).click();
  await number.fill('48 65 6C 6C 6F');
  await page.getByRole('button', { name: 'Decode them as text' }).click();
  await expect(page.locator('output')).toHaveText('Hello');

  // The plain links work both ways and carry nothing unexpected.
  await page.getByRole('button', { name: 'Number Converter →' }).click();
  await expect(page).toHaveURL(/\/number$/);
  await page.getByRole('button', { name: 'Encode / Decode →' }).click();
  await expect(page).toHaveURL(/\/encode\?mode=hex/);
  expectClean();
});

test('a blocked button says why when clicked', async ({ page }) => {
  await fresh(page);
  await page.goto('/qr');
  const download = page.getByRole('button', { name: 'Download PNG' });
  await expect(download).toHaveAttribute('aria-disabled', 'true');
  // Playwright treats aria-disabled as not clickable; people can still click it.
  await download.click({ force: true });
  await expect(page.getByText('Type something first.')).toBeVisible();
});

test('Folder Analyzer shows the tree on the page, the same text it copies and saves', async ({
  page,
  context,
}, testInfo) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // The folder input is the way in that a test can drive; the picker is a system window.
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showDirectoryPicker'));
  const { expectClean } = watch(page);
  await fresh(page);
  const folder = testInfo.outputPath('app');
  mkdirSync(`${folder}/src/components`, { recursive: true });
  mkdirSync(`${folder}/public`);
  writeFileSync(`${folder}/README.md`, '# App\n');
  writeFileSync(`${folder}/public/logo.svg`, '<svg xmlns="http://www.w3.org/2000/svg"/>\n');
  writeFileSync(`${folder}/src/main.ts`, 'const a = 1;\n'.repeat(40));
  writeFileSync(`${folder}/src/components/Button.tsx`, 'export {};\n');
  await page.goto('/folder');
  await page.locator('input[type=file]').setInputFiles(folder);

  const expected = [
    'app/',
    '├── public/',
    '│   └── logo.svg',
    '├── src/',
    '│   ├── components/',
    '│   │   └── Button.tsx',
    '│   └── main.ts',
    '└── README.md',
  ].join('\n');
  // The table comes first; the tree is one click away.
  const tree = page.getByRole('region', { name: 'Tree' });
  await expect(page.getByRole('button', { name: 'Sort by Size' })).toBeVisible();
  await expect(tree).toBeHidden();
  await page.getByRole('button', { name: 'Tree', exact: true }).click();
  await expect(tree).toBeVisible();
  expect((await tree.innerText()).trimEnd()).toBe(expected);

  // Selecting the tree by hand copies what a terminal would.
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText().then((text) => text.trimEnd()));
  await tree.locator('pre').evaluate((node) => getSelection()?.selectAllChildren(node));
  await page.keyboard.press('ControlOrMeta+c');
  await expect.poll(clipboard).toBe(expected);
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: 'Copy tree' }).click();
  await expect.poll(clipboard).toBe(expected);

  // Every level starts in the same column, whichever font draws the text.
  const left = (name: string) =>
    tree.getByText(name, { exact: true }).evaluate((node) => node.getBoundingClientRect().left);
  const [parent, child, grandchild] = [await left('src/'), await left('main.ts'), await left('Button.tsx')];
  expect(await left('logo.svg')).toBeCloseTo(child, 1);
  expect(grandchild - child).toBeCloseTo(child - parent, 1);

  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  // The table's order carries over to the tree and to the saved file.
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  await expect(tree).toBeHidden();
  await page.getByRole('button', { name: 'Sort by Size' }).click();
  await page.getByRole('button', { name: 'Tree', exact: true }).click();
  await expect(tree.locator('pre > div').nth(1)).toHaveText('├── src/');
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: '.txt' }).click();
  expect(readFileSync(await (await saved).path(), 'utf8').trimEnd()).toBe((await tree.innerText()).trimEnd());

  // A new scan keeps the view; a new visit starts on the table again.
  await page.getByLabel('Follow .gitignore').click();
  await expect(tree).toBeVisible();
  await page.reload();
  await page.locator('input[type=file]').setInputFiles(folder);
  await expect(page.getByRole('button', { name: 'Sort by Size' })).toBeVisible();
  await expect(tree).toBeHidden();
  expectClean();
});
