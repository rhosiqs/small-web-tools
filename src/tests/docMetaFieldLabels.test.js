import { describe, expect, it } from 'vitest';
import enTools from '../i18n/locales/en-US/tools.json';
import zhTools from '../i18n/locales/zh-TW/tools.json';
import source from '../components/DocMeta.jsx?raw';

const collect = (pattern) => [...new Set([...source.matchAll(pattern)].map((match) => match[1]))];

const labelKeys = collect(/(?:dbKey: |fieldLabel\()'(\w+)'/g);
const helpKeys = collect(/(?:dbKey: |fieldHelp\()'(\w+)'/g);

describe('DocMeta field labels', () => {
  it('finds the field keys it is meant to check', () => {
    expect(labelKeys.length).toBeGreaterThan(40);
    expect(helpKeys).toContain('custom');
  });

  it.each([
    ['en-US', enTools],
    ['zh-TW', zhTools],
  ])('gives every field a label and a description in %s', (_locale, tools) => {
    const { fields, fieldHelp } = tools['tool-docmeta'];
    expect(labelKeys.filter((key) => !fields?.[key])).toEqual([]);
    expect(helpKeys.filter((key) => !fieldHelp?.[key])).toEqual([]);
  });

  it('translates field labels in zh-TW instead of repeating the English text', () => {
    const en = enTools['tool-docmeta'].fields;
    const zh = zhTools['tool-docmeta'].fields;
    expect(labelKeys.filter((key) => zh[key] === en[key])).toEqual([]);
  });
});
