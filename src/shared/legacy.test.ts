import { describe, expect, it } from 'vitest';
import { legacyHashTarget, legacyPathTarget } from './legacy';

describe('legacy URLs', () => {
  it.each([
    ['/home', '/'],
    ['/home/', '/'],
    ['/home/qrcode', '/qr'],
    ['/home/tool-qrcode', '/qr'],
    ['/home/barcode', '/qr?mode=barcode'],
    ['/home/developer/base', '/number'],
    ['/home/daily/pwstrength', '/password?mode=check'],
    ['/home/simple/wheel', '/random'],
    ['/simple', '/'],
    ['/simple/codon', '/codon'],
    ['/home/speedtest', '/'],
    ['/home/privacy', '/privacy'],
    ['/home/unknown-thing', '/'],
    ['/home/QRCODE', '/qr'],
    ['/home/officemeta', '/doc-meta'],
  ])('%s -> %s', (from, to) => {
    expect(legacyPathTarget(from)).toBe(to);
  });

  it('ignores new paths', () => {
    expect(legacyPathTarget('/qr')).toBeNull();
    expect(legacyPathTarget('/')).toBeNull();
    expect(legacyPathTarget('/homepage')).toBeNull();
  });

  it('maps old hash links', () => {
    expect(legacyHashTarget('#tool-qrcode')).toBe('/qr');
    expect(legacyHashTarget('#tool-mediasplit')).toBe('/media?mode=split');
    expect(legacyHashTarget('#tool-nope')).toBe('/');
    expect(legacyHashTarget('#section-2')).toBeNull();
    expect(legacyHashTarget('')).toBeNull();
  });
});
