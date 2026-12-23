import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { dropHandoff } from './handoff';
import { readStored, removeStored, storedKeys, writeStored } from './storage';

const EVENT = 'swt-storage';

interface Change {
  key: string;
  /** The hook that made the change; it already holds the value. Absent when saved data was cleared. */
  source?: object;
  value?: unknown;
}
const announce = (change: Change) => window.dispatchEvent(new CustomEvent<Change>(EVENT, { detail: change }));

/** State that persists in localStorage and stays in sync across components and tabs. */
export function useStored<T>(key: string, fallback: T, validate?: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => readStored(key, fallback, validate));
  const self = useRef({}).current;

  // biome-ignore lint/correctness/useExhaustiveDependencies: fallback and validate are stable module-level values
  useEffect(() => {
    const reread = () => setValue(readStored(key, fallback, validate));
    const onOtherTab = (event: StorageEvent) => {
      if (event.key === `swt.${key}`) reread();
    };
    const onThisTab = (event: Event) => {
      const change = (event as CustomEvent<Change>).detail;
      if (change.key !== key || change.source === self) return;
      // Take the value itself, not a re-read: a write the browser refused must not undo the change.
      if (change.source) setValue(change.value as T);
      else reread();
    };
    window.addEventListener('storage', onOtherTab);
    window.addEventListener(EVENT, onThisTab);
    return () => {
      window.removeEventListener('storage', onOtherTab);
      window.removeEventListener(EVENT, onThisTab);
    };
  }, [key]);

  const update = useCallback(
    (next: T | ((previous: T) => T)) => {
      setValue((previous) => {
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(previous) : next;
        writeStored(key, resolved);
        queueMicrotask(() => announce({ key, source: self, value: resolved }));
        return resolved;
      });
    },
    [key, self],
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
export function clearAllStored(): void {
  const keys = storedKeys();
  for (const key of keys) removeStored(key);
  dropHandoff();
  for (const key of keys) announce({ key });
}

/** How many items this site has saved, kept current while the page is open. */
export function useStoredCount(): number {
  return useSyncExternalStore(
    (changed) => {
      window.addEventListener('storage', changed);
      window.addEventListener(EVENT, changed);
      return () => {
        window.removeEventListener('storage', changed);
        window.removeEventListener(EVENT, changed);
      };
    },
    () => storedKeys().length,
  );
}
