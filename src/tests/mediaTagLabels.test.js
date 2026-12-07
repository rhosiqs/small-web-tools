import { describe, expect, it } from 'vitest';
import { TAG_LABELS } from '../components/AudioMeta/lib/tagLabels.js';
import enTools from '../i18n/locales/en-US/tools.json';
import zhTools from '../i18n/locales/zh-TW/tools.json';
import videoMetaSource from '../components/VideoMeta.jsx?raw';
import imgMetaSource from '../components/ImgMeta.jsx?raw';
import docMetaSource from '../components/DocMeta.jsx?raw';
import audioMetaSource from '../components/AudioMeta.jsx?raw';
import asciiSource from '../components/AsciiConverter.jsx?raw';

const keys = Object.keys(TAG_LABELS);
const UNTRANSLATED = new Set(['TSRC', 'TBPM']); // ISRC and BPM read the same in both languages

const lookup = (tools, key) => key.split('.').reduce((node, part) => node?.[part], tools);
const resolves = (tools, key) => ['', '_one', '_other'].some((suffix) => typeof lookup(tools, key + suffix) === 'string' && lookup(tools, key + suffix));

describe('Audio Metadata tag labels', () => {
  it('keeps the English labels in step with the tag table', () => {
    const en = enTools['tool-audiometa'].tagLabels;
    expect(keys.filter((key) => en?.[key] !== TAG_LABELS[key])).toEqual([]);
  });

  it('translates every known tag label in zh-TW', () => {
    const zh = zhTools['tool-audiometa'].tagLabels;
    expect(keys.filter((key) => !zh?.[key])).toEqual([]);
    expect(keys.filter((key) => !UNTRANSLATED.has(key) && zh[key] === TAG_LABELS[key])).toEqual([]);
  });
});

describe('Video Metadata tag labels', () => {
  const names = JSON.parse(videoMetaSource.match(/KNOWN_TAG_NAMES = new Set\((\[[^\]]+\])\)/)[1].replaceAll("'", '"'));

  it('translates every tag name the MP4 parser emits', () => {
    expect(names).toContain('Encoder');
    expect(names.filter((name) => !zhTools['videometa-extra'].tagLabels?.[name] || zhTools['videometa-extra'].tagLabels[name] === name)).toEqual([]);
    expect(names.filter((name) => enTools['videometa-extra'].tagLabels?.[name] !== name)).toEqual([]);
  });
});

describe('metadata tool translation keys', () => {
  const sources = { imgMetaSource, docMetaSource, audioMetaSource, videoMetaSource, asciiSource };
  const literalKeys = [...new Set(Object.values(sources).flatMap((source) =>
    [...source.matchAll(/\bt\('([\w-]+(?:\.[\w-]+)+)'/g)].map((match) => match[1])))];

  it.each([
    ['en-US', enTools],
    ['zh-TW', zhTools],
  ])('resolves every literal key in %s', (_locale, tools) => {
    expect(literalKeys.length).toBeGreaterThan(50);
    expect(literalKeys.filter((key) => !resolves(tools, key))).toEqual([]);
  });
});
