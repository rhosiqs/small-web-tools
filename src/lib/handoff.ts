/**
 * Carries what someone typed from one tool to another when they open the other tool from a
 * "wrong place" hint. Kept in sessionStorage, never in the URL, so it stays in this tab.
 */
const KEY = 'swt.handoff';

export interface Handoff {
  to: string;
  text: string;
  option?: string;
}

export function handOff(handoff: Handoff) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(handoff));
  } catch {
    // Storage blocked: the other tool simply opens empty.
  }
}

/** Reads the handoff meant for this tool without removing it (safe in a state initialiser). */
export function peekHandoff(to: string): Handoff | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const handoff = parsed as Partial<Handoff>;
    if (handoff.to !== to || typeof handoff.text !== 'string') return null;
    return {
      to,
      text: handoff.text,
      option: typeof handoff.option === 'string' ? handoff.option : undefined,
    };
  } catch {
    return null;
  }
}

export function clearHandoff(to: string) {
  if (peekHandoff(to)) dropHandoff();
}

export function dropHandoff() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage blocked: there is nothing to remove.
  }
}
