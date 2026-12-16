import { useEffect, useState } from 'react';
import type { Temporal as TemporalNs } from 'temporal-polyfill';

export type TemporalApi = typeof TemporalNs;

let loading: Promise<TemporalApi> | undefined;

/** The browser's own Temporal when it has one, otherwise the polyfill, fetched only then. */
export function loadTemporal(): Promise<TemporalApi> {
  const native = (globalThis as { Temporal?: TemporalApi }).Temporal;
  if (native) return Promise.resolve(native);
  loading ??= import('temporal-polyfill').then((module) => module.Temporal);
  return loading;
}

export function useTemporal(): TemporalApi | null {
  const [api, setApi] = useState<TemporalApi | null>(
    () => (globalThis as { Temporal?: TemporalApi }).Temporal ?? null,
  );
  useEffect(() => {
    if (api) return;
    let live = true;
    void loadTemporal().then((loaded) => live && setApi(() => loaded));
    return () => {
      live = false;
    };
  }, [api]);
  return api;
}
