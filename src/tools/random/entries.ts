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
