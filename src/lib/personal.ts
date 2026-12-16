import { useCallback } from 'react';
import { isToolId, type ToolId } from '@/tools/registry';
import { isStringArray } from './storage';
import { useStored } from './useStored';

const MAX_RECENT = 6;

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

export function useRecent() {
  const [raw, setRaw] = useStored<string[]>('recent', [], isStringArray);
  const recent = raw.filter(isToolId);
  const record = useCallback(
    (id: ToolId) => setRaw((list) => [id, ...list.filter((item) => item !== id)].slice(0, MAX_RECENT)),
    [setRaw],
  );
  return { recent, record };
}
