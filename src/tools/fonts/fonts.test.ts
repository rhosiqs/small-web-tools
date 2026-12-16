import { describe, expect, it } from 'vitest';
import { looksLikeSite } from './FontsTool';

describe('site address check', () => {
  it('accepts domains and URLs', () => {
    for (const ok of ['example.com', 'https://github.com/x', 'http://a.b.c'])
      expect(looksLikeSite(ok), ok).toBe(true);
    for (const bad of ['', 'localhost', 'ftp://x.com', 'not a url'])
      expect(looksLikeSite(bad), bad).toBe(false);
  });
});
