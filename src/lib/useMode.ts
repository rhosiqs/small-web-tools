import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback } from 'react';

export function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

/** A tool mode kept in the URL (?mode=...), so each mode can be linked and old URLs can land on it. */
export function useMode<T extends string>(modes: readonly T[], fallback: T, key = 'mode') {
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const navigate = useNavigate();
  const mode = oneOf(search[key], modes) ?? fallback;
  const setMode = useCallback(
    (next: T) => {
      void navigate({
        to: '.',
        search: (previous: Record<string, unknown>) => ({
          ...previous,
          [key]: next === fallback ? undefined : next,
        }),
        replace: true,
      } as never);
    },
    [navigate, fallback, key],
  );
  return [mode, setMode] as const;
}

/** validateSearch for routes whose only search state is a mode. */
export function modeSearch<T extends string>(modes: readonly T[]) {
  return (search: Record<string, unknown>): { mode?: T } => {
    const mode = oneOf(search.mode, modes);
    return mode ? { mode } : {};
  };
}
