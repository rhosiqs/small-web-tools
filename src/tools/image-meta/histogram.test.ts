import { describe, expect, it } from 'vitest';
import { histogramOf, histogramPath, histogramPeak } from './histogram';

const pixels = (...rgba: number[][]) => new Uint8ClampedArray(rgba.flat());

describe('histogramOf', () => {
  it('bins each channel and Rec. 709 luma', () => {
    const h = histogramOf(pixels([255, 0, 0, 255], [0, 0, 0, 255], [128, 128, 128, 255], [9, 9, 9, 0]));
    expect(h.pixels).toBe(3);
    expect(h.red[255]).toBe(1);
    expect(h.luma[54]).toBe(1); // 0.2126 * 255
    expect(h.luma[128]).toBe(1);
    expect(h.luma[0]).toBe(1);
  });

  it('reports crushed blacks and blown highlights', () => {
    const h = histogramOf(
      pixels([0, 0, 0, 255], [255, 255, 255, 255], [255, 200, 10, 255], [100, 100, 100, 255]),
    );
    expect(h.shadows).toBe(0.25);
    expect(h.highlights).toBe(0.5);
  });
});

describe('drawing', () => {
  it('scales to the tallest mid-tone bin and draws 256 points', () => {
    const bins = new Uint32Array(256);
    bins[0] = 1000;
    bins[100] = 10;
    expect(histogramPeak(bins)).toBe(10);
    const path = histogramPath(bins, 10, 256, 50, false);
    expect(path.split('L')).toHaveLength(256);
    expect(path.startsWith('M0.0 0.0')).toBe(true);
  });
});
