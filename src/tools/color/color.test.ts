import { describe, expect, it } from 'vitest';
import { contrast, formatAll, fromHsv, hexOf, hsvOf, parseColor, scale, shownRatio } from './color';

describe('colour conversion', () => {
  it('parses many CSS syntaxes', () => {
    expect(hexOf(parseColor('#c2410c')!)).toBe('#C2410C');
    expect(hexOf(parseColor('c2410c')!)).toBe('#C2410C');
    expect(hexOf(parseColor('rgb(194, 65, 12)')!)).toBe('#C2410C');
    expect(hexOf(parseColor('rebeccapurple')!)).toBe('#663399');
    expect(parseColor('oklch(55% 0.17 38)')).not.toBeNull();
    expect(parseColor('nope')).toBeNull();
    expect(parseColor('')).toBeNull();
  });

  it('formats every target', () => {
    const all = formatAll(parseColor('#C2410C')!);
    expect(all.rgb).toBe('rgb(194 65 12)');
    expect(all.hsl).toBe('hsl(17 88% 40%)');
    expect(all.hsb).toBe('17°, 94%, 76%');
    expect(all.cmyk).toBe('0%, 66%, 94%, 24%');
    expect(all.oklch).toMatch(/^oklch\(55\.\d% 0\.1\d\d 3\d\.\d\)$/);
    expect(formatAll(parseColor('rgb(0 0 0 / 50%)')!).hex).toBe('#00000080');
  });

  it('round-trips HSV for the picker', () => {
    const color = parseColor('#1D4ED8')!;
    expect(hexOf(fromHsv(hsvOf(color)))).toBe('#1D4ED8');
  });

  it('grades contrast', () => {
    expect(contrast(parseColor('#C2410C')!, '#ffffff').grade).toBe('AA');
    expect(contrast(parseColor('#C2410C')!, '#000000').grade).toBe('AA-large');
    expect(contrast(parseColor('#000')!, '#fff').grade).toBe('AAA');
  });

  it('builds an 11-step scale around the colour', () => {
    const steps = scale(parseColor('#C2410C')!);
    expect(steps).toHaveLength(11);
    expect(steps[5]).toEqual({ hex: '#C2410C', self: true });
  });
  it('never rounds a failing ratio up to a pass', () => {
    const ratio = contrast(parseColor('#777777')!, '#ffffff').ratio;
    expect(ratio).toBeLessThan(4.5);
    expect(shownRatio(ratio)).toBe('4.47');
    expect(shownRatio(4.4999)).toBe('4.49');
    expect(shownRatio(21)).toBe('21.00');
  });
});
