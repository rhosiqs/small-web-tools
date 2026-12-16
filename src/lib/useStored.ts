import { useCallback, useEffect, useState } from 'react';
import { readStored, removeStored, storedKeys, writeStored } from './storage';

const EVENT = 'swt-storage';

/** State that persists in localStorage and stays in sync across components and tabs. */
export function useStored<T>(key: string, fallback: T, validate?: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => readStored(key, fallback, validate));

  // biome-ignore lint/correctness/useExhaustiveDependencies: fallback and validate are stable module-level values
  useEffect(() => {
    const sync = (event: Event) => {
      if (event instanceof StorageEvent && event.key !== `swt.${key}`) return;
      if (event instanceof CustomEvent && event.detail !== key) return;
      setValue(readStored(key, fallback, validate));
    };
    window.addEventListener('storage', sync);
    window.addEventListener(EVENT, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(EVENT, sync);
    };
  }, [key]);

  const update = useCallback(
    (next: T | ((previous: T) => T)) => {
      setValue((previous) => {
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(previous) : next;
        writeStored(key, resolved);
        queueMicrotask(() => window.dispatchEvent(new CustomEvent(EVENT, { detail: key })));
        return resolved;
      });
    },
    [key],
  );

  return [value, update] as const;
}

const isText = (value: unknown): value is string => typeof value === 'string';

/**
 * A stored text field that starts empty: the tool shows `sample` as a greyed placeholder and works
 * on it until something is typed. Earlier builds stored the sample itself; that reads as empty.
 */
export function useStoredText(key: string, ...samples: string[]) {
  const [raw, setRaw] = useStored(key, '', isText);
  const [legacy] = useState(() => samples.includes(raw));
  // biome-ignore lint/correctness/useExhaustiveDependencies: a one-time clean-up when the page opens
  useEffect(() => {
    if (legacy) setRaw('');
  }, []);
  return [legacy && samples.includes(raw) ? '' : raw, setRaw] as const;
}

/** Removes everything this site saved and tells every useStored hook to fall back to its default. */
export function clearAllStored(): number {
  const keys = storedKeys();
  for (const key of keys) removeStored(key);
  for (const key of keys) window.dispatchEvent(new CustomEvent(EVENT, { detail: key }));
  return keys.length;
}
