import { countLines, graphemes, splitWords } from '@/lib/textCount';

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

export function textStats(text: string): TextStats {
  const { cjk, others } = splitWords(text);
  const chars = graphemes(text);
  const sentences = text.match(/[^.!?。！？\n]*[\p{L}\p{N}][^.!?。！？\n]*(?:[.!?。！？]+|\n|$)/gu) ?? [];
  const freq = new Map<string, number>();
  for (const word of others) {
    const lower = word.toLocaleLowerCase();
    if (lower.length < 3 || STOP.has(lower) || /^\d+$/.test(lower)) continue;
    freq.set(lower, (freq.get(lower) ?? 0) + 1);
  }
  const topWords = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word, count]) => ({ word, count }));
  return {
    words: others.length + cjk,
    characters: chars.length,
    noSpaces: chars.filter((char) => !/^\s+$/u.test(char)).length,
    cjk,
    sentences: sentences.filter((s) => s.trim()).length,
    paragraphs: text.split(/\n\s*\n/).filter((p) => p.trim()).length,
    lines: countLines(text),
    topWords,
  };
}

/** Seconds to read or speak `words` at `perMinute`. */
export function durationSeconds(words: number, perMinute: number): number {
  return words === 0 ? 0 : Math.max(1, Math.round((words / perMinute) * 60));
}
