import { describe, expect, it } from 'vitest';
import { CONTENT_SECURITY_POLICY } from '../../functions/_shared/responseHeaders.js';

function directive(name) {
  const part = CONTENT_SECURITY_POLICY.split(';').map((item) => item.trim()).find((item) => item.startsWith(`${name} `));
  return part ? part.split(/\s+/u).slice(1) : [];
}

describe('content security policy', () => {
  it('lets the FFmpeg worker fetch the verified runtime from its Blob URLs', () => {
    // createVerifiedAssetUrl hands FFmpeg blob: URLs; the worker fetch()es the
    // WebAssembly binary from them, which connect-src governs.
    expect(directive('worker-src')).toContain('blob:');
    expect(directive('connect-src')).toContain('blob:');
  });
});
