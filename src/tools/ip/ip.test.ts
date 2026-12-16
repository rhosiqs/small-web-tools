import { describe, expect, it } from 'vitest';
import { validIp } from './IpTool';

describe('IP input validation', () => {
  it('accepts IPv4, IPv6 and empty, rejects the rest', () => {
    for (const ok of ['', '8.8.8.8', ' 1.1.1.1 ', '2001:4860:4860::8888', '::1'])
      expect(validIp(ok), ok).toBe(true);
    for (const bad of ['1', '256.1.1.1', 'example.com', '1.2.3', 'gg::1'])
      expect(validIp(bad), bad).toBe(false);
  });
});
