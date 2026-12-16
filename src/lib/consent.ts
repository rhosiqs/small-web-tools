import { useCallback, useState } from 'react';
import { useStored } from './useStored';

const isBool = (value: unknown): value is boolean => typeof value === 'boolean';

/** Per-tool permission to send data to our server. Remembered in localStorage only when asked to. */
export function useServerConsent(key: string) {
  const [stored, setStored] = useStored<boolean>(`consent.${key}`, false, isBool);
  const [session, setSession] = useState(false);
  const allowed = stored || session;
  const allow = useCallback(
    (remember: boolean) => {
      setSession(true);
      if (remember) setStored(true);
    },
    [setStored],
  );
  const revoke = useCallback(() => {
    setSession(false);
    setStored(false);
  }, [setStored]);
  return { allowed, allow, revoke };
}
