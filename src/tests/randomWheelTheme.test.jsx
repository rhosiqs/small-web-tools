import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../i18n/index.js';
import RandomWheel from '../components/RandomWheel.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;
let draws;

function stubContext() {
  // A 2D context whose every method is a no-op; arc() calls mark a redraw.
  return new Proxy({}, {
    get(target, property) {
      if (property in target) return target[property];
      if (property === 'measureText') return () => ({ width: 10 });
      if (property === 'createRadialGradient' || property === 'createLinearGradient') {
        return () => ({ addColorStop() {} });
      }
      if (property === 'arc') return () => { draws += 1; };
      return () => {};
    },
    set(target, property, value) {
      target[property] = value;
      return true;
    },
  });
}

beforeEach(async () => {
  vi.useFakeTimers();
  draws = 0;
  await i18n.changeLanguage('en-US');
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(stubContext);
  document.documentElement.setAttribute('data-theme', 'dark');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Random Wheel theme', () => {
  it('redraws when the theme changes from any control', async () => {
    await act(async () => root.render(<RandomWheel />));
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    const before = draws;

    // The header toggle has no id; it only flips data-theme on <html>.
    await act(async () => {
      document.documentElement.setAttribute('data-theme', 'light');
      await vi.advanceTimersByTimeAsync(200);
    });

    expect(draws).toBeGreaterThan(before);
  });
});
