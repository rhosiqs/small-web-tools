import { describe, expect, it } from 'vitest';
import { loadChecker } from './strength';

describe('strength checker', () => {
  it('flags common passwords and returns translation keys', async () => {
    const check = await loadChecker();
    const weak = check('Summer2024!');
    expect(weak.level).toBeLessThanOrEqual(1);
    const common = check('password');
    expect(common.level).toBe(0);
    expect(common.warning).toMatch(/^[a-zA-Z]+$/);
    const strong = check('correct-Horse-battery-staple-91x');
    expect(strong.level).toBe(3);
    expect(strong.offlineSeconds).toBeGreaterThan(1e6);
  });
});
