const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu;
const STOP = new Set([
  'the',
  'and',
  'for',
  'are',
  'but',
  'not',
  'you',
  'all',
  'any',
  'can',
  'was',
  'one',
  'our',
  'out',
  'has',
  'had',
  'its',
  'with',
  'this',
  'that',
  'from',
  'they',
  'have',
  'were',
  'will',
  'your',
  'into',
  'than',
  'then',
  'them',
  'there',
  'their',
  'what',
  'when',
  'which',
]);

export interface TextStats {
  words: number;
  characters: number;
  noSpaces: number;
  cjk: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  topWords: { word: string; count: number }[];
}

function graphemes(text: string): string[] {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

/** CJK characters count as one word each; other words are runs of letters, digits, apostrophes and hyphens. */
export function textStats(text: string): TextStats {
  const cjk = text.match(CJK)?.length ?? 0;
  const otherWords = text.replace(CJK, ' ').match(/[\p{L}\p{N}\p{M}]+(?:['’-][\p{L}\p{N}\p{M}]+)*/gu) ?? [];
  const chars = graphemes(text);
  const sentences = text.match(/[^.!?。！？\n]*[\p{L}\p{N}][^.!?。！？\n]*(?:[.!?。！？]+|\n|$)/gu) ?? [];
  const freq = new Map<string, number>();
  for (const word of otherWords) {
    const lower = word.toLocaleLowerCase();
    if (lower.length < 3 || STOP.has(lower) || /^\d+$/.test(lower)) continue;
    freq.set(lower, (freq.get(lower) ?? 0) + 1);
  }
  const topWords = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word, count]) => ({ word, count }));
  return {
    words: otherWords.length + cjk,
    characters: chars.length,
    noSpaces: chars.filter((char) => !/^\s+$/u.test(char)).length,
    cjk,
    sentences: sentences.filter((s) => s.trim()).length,
    paragraphs: text.split(/\n\s*\n/).filter((p) => p.trim()).length,
    lines: text ? text.split('\n').length : 0,
    topWords,
  };
}

/** Seconds to read or speak `words` at `perMinute`. */
export function durationSeconds(words: number, perMinute: number): number {
  return words === 0 ? 0 : Math.max(1, Math.round((words / perMinute) * 60));
}
