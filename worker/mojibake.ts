/**
 * Windows-1252 characters for the bytes 0x80–0x9F. The five bytes without a character stay control
 * characters, as browsers do. Spelled out so the result does not depend on the runtime's TextDecoder.
 */
const HIGH = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

/** The bytes the text had before it was read as Windows-1252, or null when it never was. */
function originalBytes(text: string): Uint8Array | null {
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0)!;
    const high = HIGH.indexOf(char);
    if (code > 0xff && high < 0) return null;
    bytes.push(high < 0 ? code : 0x80 + high);
  }
  return Uint8Array.from(bytes);
}

/** The text read as UTF-8 again, the same text when it was fine, or null when bytes were lost. */
function reread(text: string): string | null {
  const bytes = originalBytes(text);
  if (!bytes) return text;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    // Accented Latin text is almost never valid UTF-8, so several valid characters mean damage.
    const valid = new TextDecoder().decode(bytes).match(/[^\p{ASCII}\ufffd]/gu);
    return valid && valid.length > 1 ? null : text;
  }
}

/**
 * Registry names of networks sometimes arrive as UTF-8 that was read as Windows-1252 ("ä¸­æ–‡" for
 * "中文"). Undo that. Where bytes were lost on the way the characters cannot be known, so the
 * comma-separated parts that are damaged are left out instead of guessed.
 */
export function repairEncoding(text: string | undefined): string | undefined {
  const parts = text?.split(', ').map(reread);
  return parts?.filter((part) => part !== null).join(', ') || undefined;
}
