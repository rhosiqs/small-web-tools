/**
 * Long texts drop the variable Noto Sans TC web font: shaping it makes layout of long Chinese
 * text about 20 times slower (200,000 characters took 4 s per keystroke), so typing would lag.
 * Below the threshold the site fonts stay. See `.bulk-text` in app.css.
 */
export const BULK_CHARS = 5_000;

export function bulkClass(text: string | undefined | null): string | undefined {
  return text && text.length > BULK_CHARS ? 'bulk-text' : undefined;
}

/** Characters a result box shows; laying out more makes every keystroke slow. Copy gets all of it. */
export const PREVIEW_CHARS = 20_000;

/** The start of a long result, never ending in half a surrogate pair. */
export function previewOf(text: string): string {
  if (text.length <= PREVIEW_CHARS) return text;
  const cut = text.slice(0, PREVIEW_CHARS);
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
}
