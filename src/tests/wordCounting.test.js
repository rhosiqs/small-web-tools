import { describe, expect, it } from 'vitest';
import { countWords as countCasingWords } from '../components/CasingSwitcher.jsx';
import { countWords } from '../components/WordCounter.jsx';

describe.each([
  ['Word Counter', countWords],
  ['Casing Switcher', countCasingWords],
])('%s word count', (_name, count) => {
  it('does not count the joiners inside an emoji sequence as words', () => {
    expect(count('a 👨‍👩‍👧 b')).toBe(2);
    expect(count('👍🏽 ok ❤️ fine')).toBe(2);
    expect(count('😀 😀 hello')).toBe(1);
  });

  it('keeps combining marks and CJK counting unchanged', () => {
    expect(count('café au lait')).toBe(3);
    expect(count('中文 text')).toBe(3);
    expect(count("it's well-known")).toBe(2);
  });
});
