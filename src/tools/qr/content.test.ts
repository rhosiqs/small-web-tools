import { describe, expect, it } from 'vitest';
import { type Content, DEFAULT_CONTENT, escapeWifi, normaliseLink, payload } from './content';

const make = (patch: Partial<Content>): Content => ({ ...DEFAULT_CONTENT, ...patch });

describe('payload', () => {
  it('adds https to bare links and rejects nonsense', () => {
    expect(payload(make({ type: 'link', link: 'example.com/a' }))).toEqual({
      value: 'https://example.com/a',
    });
    expect(payload(make({ type: 'link', link: 'ftp://x.org' }))).toEqual({ value: 'ftp://x.org' });
    expect(payload(make({ type: 'link', link: 'not a link' }))).toEqual({ problem: 'link' });
    expect(payload(make({ type: 'link', link: '  ' }))).toEqual({ problem: 'empty' });
  });

  it('builds Wi-Fi codes with escaping', () => {
    expect(
      payload(make({ type: 'wifi', ssid: 'My;Net', password: 'a:b"c', security: 'WPA', hidden: true })),
    ).toEqual({
      value: 'WIFI:T:WPA;S:My\\;Net;P:a\\:b\\"c;H:true;;',
    });
    expect(payload(make({ type: 'wifi', ssid: 'Open', security: 'nopass' }))).toEqual({
      value: 'WIFI:T:nopass;S:Open;;',
    });
    expect(payload(make({ type: 'wifi', ssid: 'X', password: '' }))).toEqual({ problem: 'password' });
  });

  it('builds mailto and tel links', () => {
    expect(payload(make({ type: 'email', email: 'a@b.co', subject: 'Hi there' }))).toEqual({
      value: 'mailto:a@b.co?subject=Hi%20there',
    });
    expect(payload(make({ type: 'email', email: 'nope' }))).toEqual({ problem: 'email' });
    expect(payload(make({ type: 'phone', phone: '+886 (2) 1234-5678' }))).toEqual({
      value: 'tel:+886212345678',
    });
    expect(payload(make({ type: 'phone', phone: 'call me' }))).toEqual({ problem: 'phone' });
  });

  it('keeps text as typed', () => {
    expect(payload(make({ type: 'text', text: ' 你好 ' }))).toEqual({ value: ' 你好 ' });
  });
});

describe('helpers', () => {
  it('escape and normalise', () => {
    expect(escapeWifi('a\\b,c')).toBe('a\\\\b\\,c');
    expect(normaliseLink('mailto:x@y.z')).toBe('mailto:x@y.z');
  });
});
