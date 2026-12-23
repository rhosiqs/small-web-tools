import { describe, expect, it } from 'vitest';
import { BINARY, clock, describeCodec, parseLoci, tagRows } from './inspect';

const hex = (value: string) => Uint8Array.from(value.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));

describe('media inspect helpers', () => {
  it('describes codecs', () => {
    expect(describeCodec('avc', 'avc1.640029', 'video')).toBe('H.264 High@4.1');
    expect(describeCodec('avc', 'avc1.42E01E', 'video')).toBe('H.264 Baseline@3.0');
    expect(describeCodec('vp9', 'vp09.00.10.08', 'video')).toBe('VP9');
    expect(describeCodec('aac', 'mp4a.40.2', 'audio')).toBe('AAC LC');
    expect(describeCodec('pcm-s16', null, 'audio')).toBe('PCM (s16)');
  });

  it('formats clocks', () => {
    expect(clock(167.214)).toBe('00:02:47.214');
    expect(clock(167.214, true)).toBe('02:47');
    expect(clock(2292, true)).toBe('38:12');
    expect(clock(3725, true)).toBe('1:02:05');
    expect(clock(1.9996)).toBe('00:00:02.000');
  });

  it('reads 3GPP location atoms', () => {
    expect(parseLoci(hex('000000000000000000799c91001801680000000065617274680000'))).toBe(
      '24.0055, 121.6116',
    );
    expect(parseLoci(hex('0000'))).toBe('');
  });

  it('turns tags into rows and flags private ones', () => {
    const rows = tagRows({
      title: 'Holiday',
      artist: 'Alex Chen',
      creationTime: new Date('2026-11-03T08:40:02Z'),
      raw: {
        '©nam': 'Holiday',
        '©too': 'Lavf61.1.100',
        'com.apple.quicktime.model': 'iPhone 15 Pro',
        loci: hex('000000000000000000799c91001801680000000065617274680000'),
        '©xyz': hex('0000'),
      },
    });
    const byName = Object.fromEntries(rows.map((row) => [row.name, row]));
    expect(byName.title?.private).toBe(false);
    expect(byName.artist?.private).toBe(true);
    expect(byName.encoder?.value).toBe('Lavf61.1.100');
    expect(byName.model?.value).toBe('iPhone 15 Pro');
    expect(rows.filter((row) => row.name === 'location').map((row) => row.value)).toEqual([
      '24.0055, 121.6116',
      BINARY,
    ]);
    expect(byName.creationTime?.value).toBe('2026-11-03 08:40:02');
    expect(rows.some((row) => row.name === '©nam')).toBe(false);
  });
});
