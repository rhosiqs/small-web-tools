import { useEffect, useState } from 'react';

/**
 * The value once it has stopped changing for `delay` ms; with a delay of 0 it follows at once.
 * Long documents use it so heavy work runs when typing pauses, not on every keystroke.
 */
export function useSettled<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (delay <= 0) return;
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return delay <= 0 ? value : settled;
}
