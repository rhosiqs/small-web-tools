import { describe, expect, it } from 'vitest';
import { clampView, contains, openingView, windowOf, zoomView } from './view';

describe('timeline view', () => {
  it('opens short files whole and long files at a readable scale', () => {
    expect(openingView(40, 840)).toEqual({ start: 0, span: 40 });
    expect(openingView(1108, 840)).toEqual({ start: 0, span: 70 });
    // The same scale whatever the length, so detail never depends on it.
    expect(openingView(36_000, 840)).toEqual(openingView(1108, 840));
  });

  it('zooms around a point that stays where it is', () => {
    const view = { start: 100, span: 80 };
    const closer = zoomView(view, 0.5, 120, 1000, 840);
    expect(closer).toEqual({ start: 110, span: 40 });
    expect((120 - closer.start) / closer.span).toBeCloseTo((120 - view.start) / view.span);
    expect(zoomView(closer, 2, 120, 1000, 840)).toEqual(view);
  });

  it('never leaves the file or the zoom limits', () => {
    expect(clampView({ start: -5, span: 50 }, 100, 840)).toEqual({ start: 0, span: 50 });
    expect(clampView({ start: 90, span: 50 }, 100, 840)).toEqual({ start: 50, span: 50 });
    expect(zoomView({ start: 20, span: 60 }, 8, 50, 100, 840)).toEqual({ start: 0, span: 100 });
    expect(zoomView({ start: 20, span: 2 }, 0.001, 21, 100, 750).span).toBe(1);
    expect(clampView({ start: 0, span: 5 }, 0.3, 840)).toEqual({ start: 0, span: 0.3 });
    expect(contains({ start: 10, span: 5 }, 15)).toBe(true);
    expect(contains({ start: 10, span: 5 }, 15.1)).toBe(false);
  });

  it('places the overview window, never too small to grab', () => {
    expect(windowOf({ start: 25, span: 50 }, 100, 0.02)).toEqual({ left: 0.25, size: 0.5 });
    expect(windowOf({ start: 9990, span: 10 }, 10_000, 0.02)).toEqual({ left: 0.98, size: 0.02 });
    expect(windowOf({ start: 0, span: 10 }, 10, 0.02)).toEqual({ left: 0, size: 1 });
  });
});
