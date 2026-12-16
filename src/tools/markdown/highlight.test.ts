import { describe, expect, it } from 'vitest';
import { guessLanguage, highlight, resolveLanguage } from './highlight';

describe('resolveLanguage', () => {
  it('maps aliases', () => {
    expect(resolveLanguage('ts')).toBe('typescript');
    expect(resolveLanguage('Shell')).toBe('bash');
    expect(resolveLanguage('yml')).toBe('yaml');
    expect(resolveLanguage('brainfuck')).toBeNull();
  });
});

describe('guessLanguage', () => {
  it.each([
    ['{"a": 1}', 'json'],
    ['npm install\nnpm run dev', 'bash'],
    ['def main():\n    print("hi")', 'python'],
    ['export function f(text: string) {\n  return text;\n}', 'typescript'],
    ['const a = 1;\nconsole.log(a);', 'javascript'],
    ['SELECT * FROM users;', 'sql'],
    ['<div class="x"></div>', 'html'],
    ['fn main() {\n    let mut x = 1;\n}', 'rust'],
    ['.card { color: red; }', 'css'],
    ['name: build\non: push', 'yaml'],
    ['just some words', null],
  ])('%s → %s', (code, expected) => {
    expect(guessLanguage(code)).toBe(expected);
  });
});

describe('highlight', () => {
  it('returns plain lines for plain text', async () => {
    expect(await highlight('a\nb', null)).toEqual([[{ content: 'a' }], [{ content: 'b' }]]);
  });

  it('colours tokens in both themes', async () => {
    const lines = await highlight('const a = 1;', 'javascript');
    expect(lines).toHaveLength(1);
    const keyword = lines[0]!.find((token) => token.content === 'const');
    expect(keyword?.light).toMatch(/^#/);
    expect(keyword?.dark).toMatch(/^#/);
    expect(keyword?.light).not.toBe(keyword?.dark);
  });
});
