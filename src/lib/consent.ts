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
      // Only one of the two, so clearing the saved data also takes back a remembered permission.
      if (remember) setStored(true);
      else setSession(true);
    },
    [setStored],
  );
  const revoke = useCallback(() => {
    setSession(false);
    setStored(false);
  }, [setStored]);
  return { allowed, allow, revoke };
}
