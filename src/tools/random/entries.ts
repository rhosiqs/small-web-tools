/** Entries are one per line; blank lines and surrounding spaces are ignored. */
export function parseEntries(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Deal shuffled entries round-robin into `count` groups, so sizes differ by at most one. */
export function splitIntoGroups<T>(items: readonly T[], count: number): T[][] {
  const groups = Array.from({ length: Math.max(1, count) }, () => [] as T[]);
  items.forEach((item, index) => {
    groups[index % groups.length]!.push(item);
  });
  return groups;
}

/**
 * The text to copy: one entry per line with no numbers, so it can be pasted as a list. Titles are
 * only for telling several groups apart; a single list has none.
 */
export function groupsAsText(groups: readonly (readonly string[])[], title: (n: number) => string): string {
  if (groups.length === 1) return groups[0]!.join('\n');
  return groups.map((items, g) => [title(g + 1), ...items].join('\n')).join('\n\n');
}

/** Final wheel rotation (degrees) that lands segment `index` of `total` under the top pointer. */
export function rotationFor(current: number, index: number, total: number, turns = 6): number {
  const target = 360 - ((index + 0.5) / total) * 360;
  return current - (current % 360) + 360 * turns + target;
}

export function sortEntries(items: readonly string[], locale: string): string[] {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  return items.slice().sort(collator.compare);
}

/**
 * Rough width of a text in ems, for choosing a font size: CJK and emoji are wide, a space or
 * an i is narrow. Past 200 characters every text gets the smallest size, so the rest is not measured.
 */
export function widthInEms(text: string): number {
  let width = 0;
  for (const { segment } of new Intl.Segmenter().segment(text.slice(0, 200))) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(segment)) width += 1.4;
    else if (/[\u1100-\u11ff\u2e80-\ud7ff\uf900-\ufaff\uff00-\uff60MW@%]/.test(segment)) width += 1;
    else if (/[mw]/.test(segment)) width += 0.9;
    else if (/[fijlrt]/.test(segment)) width += 0.45;
    else if (segment === ' ') width += 0.35;
    else width += /\p{Lu}/u.test(segment) ? 0.77 : 0.65;
  }
  return Math.max(width, 0.65);
}

// Wheel units: the wheel has a radius of 104 and its hub 14 (see RandomTool).
const LABEL_OUTER = 98;
const LABEL_INNER = 20;
const LABEL_MAX = 20;
const LABEL_MIN = 7;
/** Height of a line in ems, with a little air so an emoji does not touch the slice's edges. */
const LABEL_LINE = 1.25;

/**
 * The largest label that fits a wheel slice. The text runs along the radius, so its inner end is
 * the tight spot: the slice must still be as wide there as the line is high. A text that would get
 * smaller than LABEL_MIN is shortened instead. `radius` is where the middle of the text goes.
 */
export function wheelLabel(entry: string, total: number): { text: string; size: number; radius: number } {
  // Width of the slice per unit of radius. One or two slices are never too narrow.
  const spread = total > 2 ? 2 * Math.tan(Math.PI / total) : Number.POSITIVE_INFINITY;
  const sizeOf = (text: string) => {
    const ems = widthInEms(text);
    return Math.min(LABEL_MAX, (LABEL_OUTER - LABEL_INNER) / ems, LABEL_OUTER / (LABEL_LINE / spread + ems));
  };
  // No more than 10 characters are ever shown, so the rest of a long entry is not split up.
  const characters = Array.from(new Intl.Segmenter().segment(entry.slice(0, 200)), (part) => part.segment);
  let kept = characters.length > 10 ? 9 : characters.length;
  const shorten = () => (kept < characters.length ? `${characters.slice(0, kept).join('')}…` : entry);
  while (kept > 1 && sizeOf(shorten()) < LABEL_MIN) kept -= 1;
  const text = shorten();
  const size = sizeOf(text);
  const inner = Math.max(LABEL_INNER, (size * LABEL_LINE) / spread);
  return { text, size, radius: (inner + LABEL_OUTER) / 2 };
}
