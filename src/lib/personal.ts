import { useCallback } from 'react';
import { isToolId, type ToolId } from '@/tools/registry';
import { isStringArray } from './storage';
import { useStored } from './useStored';

// "Recently used" was removed; clear what earlier builds stored.
try {
  globalThis.localStorage?.removeItem('swt.recent');
} catch {
  // Storage blocked: nothing to clear.
}

export function useFavourites() {
  const [raw, setRaw] = useStored<string[]>('favourites', [], isStringArray);
  const favourites = raw.filter(isToolId);
  const toggle = useCallback(
    (id: ToolId) =>
      setRaw((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id])),
    [setRaw],
  );
  return { favourites, isFavourite: (id: ToolId) => favourites.includes(id), toggle };
}
