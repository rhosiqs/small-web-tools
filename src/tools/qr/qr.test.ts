import { describe, expect, it } from 'vitest';
import {
  BARCODE_FORMATS,
  BARCODE_SAMPLES,
  barcodeSvg,
  checkBarcode,
  DEFAULT_BARCODE,
  gs1CheckDigit,
} from './barcode';
import { buildQrSvg, DEFAULT_STYLE, isStyle, PRESETS, presetOf, qrMatrix, scanCheck } from './qrSvg';

describe('buildQrSvg', () => {
  const matrix = qrMatrix('https://example.com', 'medium');

  it('encodes a version 2 code for a short link', () => {
    expect(matrix.length).toBe(25);
  });

  it('draws modules, three finders and the quiet zone', () => {
    const { svg, width, height } = buildQrSvg(matrix, DEFAULT_STYLE);
    expect(width).toBe(25 + 8);
    expect(height).toBe(width);
    expect(svg.match(/<path /g)).toHaveLength(2);
    expect(svg).toContain('fill-rule="evenodd"');
    expect(svg).toContain('fill="#FFFFFF"');
  });

  it('adds a caption band, gradient and logo with escaping', () => {
    const style = { ...DEFAULT_STYLE, gradient: true, caption: 'Scan <me> & go', transparent: true };
    const { svg, height, width } = buildQrSvg(matrix, style, 'data:image/png;base64,AAA=');
    expect(height).toBeGreaterThan(width);
    expect(svg).toContain('url(#qr-gradient)');
    expect(svg).toContain('Scan &lt;me&gt; &amp; go');
    expect(svg).toContain('<image href="data:image/png;base64,AAA="');
    expect(svg).not.toContain('<rect width="100%"');
  });

  it('leaves the logo area empty', () => {
    const plain = buildQrSvg(matrix, DEFAULT_STYLE).svg.length;
    const withLogo = buildQrSvg(matrix, { ...DEFAULT_STYLE, logoSize: 30 }, 'data:,').svg;
    expect(withLogo.split('<path ')[1]!.length).toBeLessThan(plain);
  });
});

describe('scanCheck', () => {
  it('grades contrast and inversion', () => {
    expect(scanCheck(DEFAULT_STYLE).level).toBe('ok');
    expect(scanCheck({ ...DEFAULT_STYLE, fg: '#F2CC6B' }).level).toBe('bad');
    const inverted = scanCheck({ ...DEFAULT_STYLE, fg: '#FFFFFF', bg: '#1C1B18' });
    expect(inverted.inverted).toBe(true);
    expect(inverted.level).toBe('warn');
  });
});

describe('presets', () => {
  it('recognises the preset a style matches', () => {
    expect(presetOf(DEFAULT_STYLE)).toBe('soft');
    expect(presetOf({ ...DEFAULT_STYLE, ...PRESETS.dots })).toBe('dots');
    expect(presetOf({ ...DEFAULT_STYLE, fg: '#6D28D9' })).toBeNull();
    expect(isStyle(DEFAULT_STYLE)).toBe(true);
    expect(isStyle({ ...DEFAULT_STYLE, fg: 'red' })).toBe(false);
  });
});

describe('checkBarcode', () => {
  it('computes and verifies GS1 check digits', () => {
    expect(gs1CheckDigit('400638133393')).toBe(1);
    expect(checkBarcode('ean13', '400638133393')).toEqual({ value: '4006381333931' });
    expect(checkBarcode('ean13', '4006381333932')).toEqual({ problem: 'checksum' });
    expect(checkBarcode('ean13', '12345')).toEqual({ problem: 'length-ean13' });
    expect(checkBarcode('upca', '03600029145')).toEqual({ value: '036000291452' });
    expect(checkBarcode('ean8', '9638507')).toEqual({ value: '96385074' });
  });

  it('checks character sets', () => {
    expect(checkBarcode('code128', 'SWT-2026-0001')).toEqual({ value: 'SWT-2026-0001' });
    expect(checkBarcode('code128', '中文')).toEqual({ problem: 'ascii' });
    expect(checkBarcode('code39', 'abc-1')).toEqual({ value: 'ABC-1' });
    expect(checkBarcode('code39', 'a_b')).toEqual({ problem: 'code39' });
    expect(checkBarcode('itf', '123')).toEqual({ problem: 'even' });
    expect(checkBarcode('ean8', 'abc')).toEqual({ problem: 'digits' });
  });
});

describe('barcodeSvg', () => {
  it.each(BARCODE_FORMATS)('draws the %s sample with its own encoder', async (format) => {
    const svg = await barcodeSvg(BARCODE_SAMPLES[format], { ...DEFAULT_BARCODE, format }, null);
    expect(svg).toMatch(/^<svg width="[\d.]+" height="[\d.]+" /);
    expect(svg.match(/<path /g)?.length).toBeGreaterThan(1);
  });

  it('draws an SVG with the chosen colour', async () => {
    const svg = await barcodeSvg('SWT-2026-0001', DEFAULT_BARCODE, '#FFFFFF');
    expect(svg).toMatch(/^<svg/);
    expect(svg.toUpperCase()).toContain('#1C1B18');
  });
});
