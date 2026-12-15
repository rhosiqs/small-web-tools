import { describe, expect, it } from 'vitest';
import i18n from '../i18n/index.js';

describe('password length label', () => {
  it('uses the singular for one character', async () => {
    await i18n.changeLanguage('en-US');
    expect(i18n.t('tool-password.ui.currentLength', { ns: 'tools', count: 1 })).toBe('Current length: 1 character');
    expect(i18n.t('tool-password.ui.currentLength', { ns: 'tools', count: 12 })).toBe('Current length: 12 characters');
  });
});
