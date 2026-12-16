import { describe, expect, it } from 'vitest';
import { extensionOf, formatSize, prettyName } from './format';

describe('format', () => {
  it('prettifies tag names', () => {
    expect(prettyName('BodySerialNumber')).toBe('Body serial number');
    expect(prettyName('FNumber')).toBe('F number');
    expect(prettyName('ISOSpeedRatings')).toBe('ISO speed ratings');
    expect(prettyName('last-modified_by')).toBe('Last modified by');
  });
  it('formats sizes', () => {
    expect(formatSize(640, 'en')).toBe('640 B');
    expect(formatSize(2_800_000, 'en')).toBe('2.8 MB');
    expect(formatSize(412_000, 'en')).toBe('412 KB');
  });
  it('reads extensions', () => {
    expect(extensionOf('Q4 report.docx')).toBe('DOCX');
    expect(extensionOf('.env')).toBe('');
  });
});
