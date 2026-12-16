import { describe, expect, it } from 'vitest';
import { cleanSvg, fitSize } from './svg';

describe('cleanSvg', () => {
  it('removes scripts, handlers and external references and keeps the drawing', () => {
    const result = cleanSvg(
      `<svg viewBox="0 0 120 60" onload="x()"><script>alert(1)</script><a href="https://evil.test"><rect width="10" height="10" fill="url(#g)"/></a><image href="https://x.test/a.png"/><image href="data:image/png;base64,AAAA"/><use href="#g"/><foreignObject><div/></foreignObject></svg>`,
    );
    if (typeof result === 'string') throw new Error(result);
    expect(result.removed).toEqual({ script: 1, foreign: 1, handler: 1, external: 2 });
    expect(result.svg).not.toMatch(/script|onload|evil|x\.test/);
    expect(result.svg).toContain('data:image/png');
    expect(result.svg).toContain('href="#g"');
    expect([result.width, result.height]).toEqual([120, 60]);
  });

  it('works out the size from width, height and viewBox', () => {
    const only = (s: string) => {
      const r = cleanSvg(s);
      return typeof r === 'string' ? r : [r.width, r.height];
    };
    expect(only('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"/>')).toEqual([200, 100]);
    expect(only('<svg xmlns="http://www.w3.org/2000/svg" width="200" viewBox="0 0 40 10"/>')).toEqual([
      200, 50,
    ]);
    expect(only('<svg xmlns="http://www.w3.org/2000/svg" width="100%"/>')).toEqual([300, 150]);
  });

  it('reports bad input', () => {
    expect(cleanSvg('  ')).toBe('empty');
    expect(cleanSvg('<svg><g></svg>')).toBe('parse');
    expect(cleanSvg('<html xmlns="http://www.w3.org/1999/xhtml"/>')).toBe('not-svg');
  });

  it('caps the output size', () => {
    expect(fitSize(16384, 100)).toEqual({ width: 8192, height: 50 });
  });
});
