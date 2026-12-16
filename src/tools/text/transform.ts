export const CASE_OPS = ['upper', 'lower', 'title', 'sentence', 'invert'] as const;
export const CODE_OPS = ['camel', 'pascal', 'snake', 'kebab', 'constant'] as const;
export const SLASH_OPS = ['toForward', 'toBack', 'doubleBack', 'fileUrl'] as const;
export type Op = (typeof CASE_OPS)[number] | (typeof CODE_OPS)[number] | (typeof SLASH_OPS)[number];

/** Splits an identifier or phrase into words: spaces, punctuation and camelCase humps all separate words. */
export function splitWords(line: string): string[] {
  return line
    .replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const capitalize = (word: string) => word.charAt(0).toLocaleUpperCase() + word.slice(1).toLocaleLowerCase();

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Restores the exact spelling of protected terms (e.g. GitHub, API) after a case change. */
function keepTerms(text: string, keep: readonly string[]): string {
  return keep.reduce((acc, term) => {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, 'giu');
    return acc.replace(pattern, term);
  }, text);
}

const perLine = (text: string, fn: (words: string[]) => string) =>
  text
    .split('\n')
    .map((line) => fn(splitWords(line)))
    .join('\n');

export function transform(op: Op, text: string, keep: readonly string[] = []): string {
  switch (op) {
    case 'upper':
      return keepTerms(text.toLocaleUpperCase(), keep);
    case 'lower':
      return keepTerms(text.toLocaleLowerCase(), keep);
    case 'title':
      return keepTerms(
        text.replace(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu, (word) => capitalize(word)),
        keep,
      );
    case 'sentence':
      return keepTerms(
        text
          .toLocaleLowerCase()
          .replace(
            /(^\s*|[.!?。！？]\s*|\n\s*)(\p{Ll})/gu,
            (_, lead: string, letter: string) => lead + letter.toLocaleUpperCase(),
          ),
        keep,
      );
    case 'invert':
      return Array.from(text, (char) => {
        const upper = char.toLocaleUpperCase();
        return char === upper ? char.toLocaleLowerCase() : upper;
      }).join('');
    case 'camel':
      return perLine(text, (words) =>
        words.map((w, i) => (i ? capitalize(w) : w.toLocaleLowerCase())).join(''),
      );
    case 'pascal':
      return perLine(text, (words) => words.map(capitalize).join(''));
    case 'snake':
      return perLine(text, (words) => words.map((w) => w.toLocaleLowerCase()).join('_'));
    case 'kebab':
      return perLine(text, (words) => words.map((w) => w.toLocaleLowerCase()).join('-'));
    case 'constant':
      return perLine(text, (words) => words.map((w) => w.toLocaleUpperCase()).join('_'));
    case 'toForward':
      return text.replace(/\\+/g, '/');
    case 'toBack':
      return text.replace(/\//g, '\\');
    case 'doubleBack':
      return text.replace(/\\/g, '\\\\');
    case 'fileUrl':
      return text
        .split('\n')
        .map((line) => toFileUrl(line))
        .join('\n');
  }
}

/** C:\Users\a b\x.pdf -> file:///C:/Users/a%20b/x.pdf ; /home/a -> file:///home/a */
export function toFileUrl(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return '';
  let forward = trimmed.replace(/\\+/g, '/');
  if (/^[A-Za-z]:\//.test(forward)) forward = `/${forward}`;
  else if (forward.startsWith('//')) return `file:${forward.split('/').map(encodeURIComponent).join('/')}`;
  const encoded = forward
    .split('/')
    .map((part, index) => (index === 1 && /^[A-Za-z]:$/.test(part) ? part : encodeURIComponent(part)))
    .join('/');
  return `file://${encoded}`;
}

export function parseKeep(value: string): string[] {
  return value
    .split(/[,\n]/)
    .map((term) => term.trim())
    .filter(Boolean);
}
