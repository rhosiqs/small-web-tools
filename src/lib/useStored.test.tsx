import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAllStored, useStored } from './useStored';

interface Settings {
  size: number;
}
const FALLBACK: Settings = { size: 1 };

type Stored = ReturnType<typeof useStored<Settings>>;
interface Probe {
  latest: Stored;
  renders: number;
}

function Reader({ into }: { into: (stored: Stored) => void }) {
  into(useStored('test.settings', FALLBACK));
  return null;
}

describe('useStored', () => {
  let root: Root;
  let first: Probe;
  let second: Probe;

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    localStorage.clear();
    first = { latest: [FALLBACK, () => {}], renders: 0 };
    second = { latest: [FALLBACK, () => {}], renders: 0 };
    const record = (probe: Probe) => (stored: Stored) => {
      probe.latest = stored;
      probe.renders += 1;
    };
    root = createRoot(document.createElement('div'));
    const a = record(first);
    const b = record(second);
    await act(async () =>
      root.render(
        <>
          <Reader into={a} />
          <Reader into={b} />
        </>,
      ),
    );
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('saves the value and renders the component that changed it once', async () => {
    const next = { size: 2 };
    first.renders = 0;
    await act(async () => first.latest[1](next));
    expect(first.latest[0]).toBe(next);
    expect(first.renders).toBe(1);
    expect(localStorage.getItem('swt.test.settings')).toBe('{"size":2}');
  });

  it('updates other components that use the same key', async () => {
    await act(async () => first.latest[1]({ size: 2 }));
    expect(second.latest[0]).toEqual({ size: 2 });
    await act(async () => second.latest[1]((previous) => ({ size: previous.size + 1 })));
    expect(first.latest[0]).toEqual({ size: 3 });
  });

  it('keeps the new value when the browser refuses to store it', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    await act(async () => first.latest[1]({ size: 9 }));
    expect(first.latest[0]).toEqual({ size: 9 });
    expect(second.latest[0]).toEqual({ size: 9 });
  });

  it('follows a change made in another tab', async () => {
    localStorage.setItem('swt.test.settings', '{"size":5}');
    await act(async () => window.dispatchEvent(new StorageEvent('storage', { key: 'swt.test.settings' })));
    expect(first.latest[0]).toEqual({ size: 5 });
  });

  it('falls back to the default when everything saved is cleared', async () => {
    await act(async () => first.latest[1]({ size: 2 }));
    await act(async () => clearAllStored());
    expect(first.latest[0]).toEqual(FALLBACK);
    expect(second.latest[0]).toEqual(FALLBACK);
  });
});
