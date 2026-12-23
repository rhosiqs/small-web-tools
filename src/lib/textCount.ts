/** Word, character and line counts, shared so Word Counter and the Markdown editor always agree. */

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu;
const WORD = /[\p{L}\p{N}\p{M}]+(?:['’-][\p{L}\p{N}\p{M}]+)*/gu;
/** Printable ASCII, common Chinese and full-width forms: each is always one character on its own. */
const PLAIN = /^[\t\n\x20-\x7e\u2010-\u2027\u3001-\u3029\u4e00-\u9fff\uff01-\uff60]*$/;

/** CJK characters count as one word each; other words are runs of letters, digits, apostrophes and hyphens. */
export function splitWords(text: string): { cjk: number; others: string[] } {
  return {
    cjk: text.match(CJK)?.length ?? 0,
    others: text.replace(CJK, ' ').match(WORD) ?? [],
  };
}

export function countWords(text: string): number {
  const { cjk, others } = splitWords(text);
  return cjk + others.length;
}

/** What a person sees as characters: an emoji with a skin tone, or a letter with its accent, is one. */
export function graphemes(text: string): string[] {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

/** Same as `graphemes(text).length`, without the slow segmenter when the text cannot need it. */
export function countCharacters(text: string): number {
  return PLAIN.test(text) ? text.length : graphemes(text).length;
}

export function countLines(text: string): number {
  return text ? text.split('\n').length : 0;
}
