/**
 * Hex shows up in two tools: Number Converter (a number's value in another base) and
 * Encode / Decode (text as bytes). These spot input that was typed into the other one.
 */

/** Number Converter input that is clearly text, not a number in any base. */
export function numberInputLooksLikeText(input: string, base: string, invalid: boolean) {
  const text = input.trim();
  if (!invalid || base === 'roman' || !text) return false;
  if (/^[-+]?0[xbo][0-9a-f_]+$/i.test(text)) return false;
  return /[^\d\s,_.+-]/.test(text);
}

/** Number Converter hex input made of spaced byte pairs: usually text bytes, like 48 65 6C. */
export function numberInputLooksLikeBytes(input: string, base: string) {
  return base === 'hex' && /^\s*[0-9a-f]{2}(?:\s+[0-9a-f]{2}){2,}\s*$/i.test(input);
}

/** Encode / Decode (hex tab) input that is one number rather than text or bytes. */
export function encodeInputLooksLikeNumber(input: string, direction: 'encode' | 'decode') {
  const text = input.trim();
  if (direction === 'encode') return /^-?\d{1,30}$/.test(text);
  return /^0x[0-9a-f]+$/i.test(text) || (/^[0-9a-f]+$/i.test(text) && text.length % 2 === 1);
}
