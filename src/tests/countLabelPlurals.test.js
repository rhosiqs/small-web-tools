import { describe, expect, it } from 'vitest';
import i18n from '../i18n/index.js';

const cases = [
  ['imgmeta-extra.foundTags', 'Found 1 metadata tag', 'Found 3 metadata tags'],
  ['tool-docmeta.ui.foundParameters', 'Found 1 metadata parameter', 'Found 3 metadata parameters'],
  ['tool-docmeta.ui.parsedCount', 'Parsed 1 file.', 'Parsed 3 files.'],
  ['tool-audiometa.ui.fileCount', '1 file', '3 files'],
  ['tool-audiometa.ui.loadedCount', 'Loaded 1 file.', 'Loaded 3 files.'],
  ['tool-videometa.ui.fileCount', '1 file', '3 files'],
  ['tool-videometa.ui.loadedCount', 'Loaded 1 file.', 'Loaded 3 files.'],
  ['tool-password.ui.time.seconds', '1 second', '3 seconds'],
  ['tool-password.ui.time.days', '1 day', '3 days'],
  ['tool-password.ui.time.millennia', '1 millennium', '3 millennia'],
];

describe('count labels', () => {
  it.each(cases)('%s agrees with its count in English', async (key, one, many) => {
    await i18n.changeLanguage('en-US');
    expect(i18n.t(key, { ns: 'tools', count: 1 })).toBe(one);
    expect(i18n.t(key, { ns: 'tools', count: 3 })).toBe(many);
  });

  it.each(cases)('%s resolves in Traditional Chinese', async (key) => {
    await i18n.changeLanguage('zh-TW');
    const text = i18n.t(key, { ns: 'tools', count: 1 });
    expect(text).toContain('1');
    expect(text).not.toContain(key);
    await i18n.changeLanguage('en-US');
  });
});
