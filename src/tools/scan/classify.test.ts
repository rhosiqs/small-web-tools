import { describe, expect, it } from 'vitest';
import { classify, formatName, groupProduct, parseWifi, toCsv } from './classify';

describe('classify', () => {
  it('recognises the common payloads', () => {
    expect(classify('https://example.com/menu', 'QRCode')).toEqual({
      kind: 'link',
      href: 'https://example.com/menu',
    });
    expect(classify('javascript:alert(1)', 'QRCode').kind).toBe('text');
    expect(classify('mailto:a@b.co?subject=Hi', 'QRCode').kind).toBe('email');
    expect(classify('MATMSG:TO:a@b.co;SUB:x;;', 'QRCode')).toEqual({ kind: 'email', href: 'mailto:a@b.co' });
    expect(classify('tel:+886 2 1234', 'QRCode')).toEqual({ kind: 'phone', href: 'tel:+88621234' });
    expect(classify('BEGIN:VCARD\nFN:A\nEND:VCARD', 'QRCode').kind).toBe('contact');
    expect(classify('geo:25.03,121.56', 'QRCode').kind).toBe('place');
    expect(classify('4710088412345', 'EAN13').kind).toBe('product');
    expect(classify('LOT 24-118', 'DataMatrix').kind).toBe('text');
  });

  it('parses Wi-Fi with escapes', () => {
    const b = String.fromCharCode(92);
    expect(parseWifi(`WIFI:T:WPA;S:My${b};Net;P:a${b}:b;H:true;;`)).toEqual({
      ssid: 'My;Net',
      password: 'a:b',
      security: 'WPA',
      hidden: true,
    });
    expect(parseWifi('WIFI:S:Open;T:nopass;;')).toEqual({
      ssid: 'Open',
      password: '',
      security: '',
      hidden: false,
    });
  });
});

describe('helpers', () => {
  it('names formats and groups digits', () => {
    expect(formatName('QRCode')).toBe('QR code');
    expect(formatName('Whatever')).toBe('Whatever');
    expect(groupProduct('4710088412345')).toBe('4 710088 412345');
  });

  it('writes CSV with quoting', () => {
    const csv = toCsv([
      {
        time: new Date('2026-01-01T00:00:00Z'),
        format: 'QR code',
        kind: 'text',
        text: 'a,"b"',
        source: 'camera',
      },
    ]);
    expect(csv).toContain('2026-01-01T00:00:00.000Z,QR code,text,"a,""b""",camera');
  });
});
