import { describe, expect, it } from 'vitest';
import { type Content, DEFAULT_CONTENT, escapeWifi, payload, textPayload, upgradeContent } from './content';

const make = (patch: Partial<Content>): Content => ({ ...DEFAULT_CONTENT, ...patch });

describe('payload', () => {
  it('adds https to bare domains and keeps everything else as typed', () => {
    expect(payload(make({ type: 'text', text: 'example.com/a' }))).toEqual({
      value: 'https://example.com/a',
    });
    expect(payload(make({ type: 'text', text: ' www.example.com ' }))).toEqual({
      value: 'https://www.example.com',
    });
    expect(payload(make({ type: 'text', text: 'ftp://x.org' }))).toEqual({ value: 'ftp://x.org' });
    expect(payload(make({ type: 'text', text: 'not a link' }))).toEqual({ value: 'not a link' });
    expect(payload(make({ type: 'text', text: 'Version 1.2' }))).toEqual({ value: 'Version 1.2' });
    expect(payload(make({ type: 'text', text: '  ' }))).toEqual({ problem: 'empty' });
  });

  it('turns a saved Link from older builds into the merged field', () => {
    const { type: _type, ...rest } = DEFAULT_CONTENT;
    expect(upgradeContent({ ...rest, type: 'link', link: 'shop.example', text: 'old' })).toMatchObject({
      type: 'text',
      text: 'shop.example',
    });
    expect(upgradeContent({ ...rest, type: 'link', link: '', text: 'kept' }).text).toBe('kept');
    expect('link' in upgradeContent({ ...rest, type: 'wifi', link: 'x' })).toBe(false);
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
    expect(textPayload('mailto:x@y.z')).toBe('mailto:x@y.z');
  });
});
