/** Password, passphrase and PIN generation with the browser's cryptographic random source. */

export const CHAR_SETS = {
  upper: { all: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', lookAlikes: 'IO' },
  lower: { all: 'abcdefghijklmnopqrstuvwxyz', lookAlikes: 'l' },
  digits: { all: '0123456789', lookAlikes: '01' },
  symbols: { all: '!@#$%^&*-_=+?', lookAlikes: '' },
} as const;
export type CharSet = keyof typeof CHAR_SETS;
export const CHAR_SET_IDS = Object.keys(CHAR_SETS) as CharSet[];

export type Kind = 'chars' | 'words' | 'pin';
export const LENGTH_LIMITS: Record<Kind, { min: number; max: number; initial: number }> = {
  chars: { min: 8, max: 64, initial: 20 },
  words: { min: 3, max: 10, initial: 5 },
  pin: { min: 4, max: 12, initial: 6 },
};

export interface Settings {
  kind: Kind;
  length: number;
  sets: Record<CharSet, boolean>;
  avoidLookAlikes: boolean;
  separator: '-' | ' ' | '.' | '_';
  capitalise: boolean;
  addNumber: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  kind: 'chars',
  length: 20,
  sets: { upper: true, lower: true, digits: true, symbols: true },
  avoidLookAlikes: true,
  separator: '-',
  capitalise: true,
  addNumber: true,
};

/** A uniform integer in [0, max) without modulo bias. */
type RandomSource = (array: Uint32Array<ArrayBuffer>) => Uint32Array<ArrayBuffer>;
const cryptoSource: RandomSource = (array) => crypto.getRandomValues(array);

export function randomInt(max: number, source: RandomSource = cryptoSource) {
  if (!Number.isInteger(max) || max <= 0 || max > 2 ** 32) throw new RangeError('max out of range');
  const limit = 2 ** 32 - (2 ** 32 % max);
  const buffer = new Uint32Array(1);
  for (;;) {
    const value = source(buffer)[0]!;
    if (value < limit) return value % max;
  }
}

export function poolFor(set: CharSet, avoidLookAlikes: boolean) {
  const { all, lookAlikes } = CHAR_SETS[set];
  return avoidLookAlikes
    ? Array.from(all)
        .filter((c) => !lookAlikes.includes(c))
        .join('')
    : all;
}

export function activeSets(settings: Settings): CharSet[] {
  const chosen = CHAR_SET_IDS.filter((id) => settings.sets[id]);
  return chosen.length ? chosen : ['lower'];
}

function clampLength(settings: Settings) {
  const { min, max } = LENGTH_LIMITS[settings.kind];
  return Math.min(max, Math.max(min, Math.round(settings.length)));
}

/** Characters: every chosen set appears at least once (rejection sampling keeps the result uniform among such strings). */
function makeChars(settings: Settings) {
  const sets = activeSets(settings);
  const pools = sets.map((set) => poolFor(set, settings.avoidLookAlikes));
  const pool = pools.join('');
  const length = clampLength(settings);
  for (;;) {
    const out = Array.from({ length }, () => pool[randomInt(pool.length)]!).join('');
    if (pools.every((p) => Array.from(out).some((c) => p.includes(c)))) return out;
  }
}

function makeWords(settings: Settings, words: readonly string[]) {
  const picked = Array.from({ length: clampLength(settings) }, () => {
    const word = words[randomInt(words.length)]!;
    return settings.capitalise ? word[0]!.toUpperCase() + word.slice(1) : word;
  });
  if (settings.addNumber) picked.push(String(randomInt(100)));
  return picked.join(settings.separator);
}

export function generate(settings: Settings, words: readonly string[] = []) {
  if (settings.kind === 'pin')
    return Array.from({ length: clampLength(settings) }, () => randomInt(10)).join('');
  if (settings.kind === 'words') return makeWords(settings, words);
  return makeChars(settings);
}

/** Entropy of the generator itself (what an attacker who knows the settings must search). */
export function entropyBits(settings: Settings, wordCount = 7776) {
  const length = clampLength(settings);
  if (settings.kind === 'pin') return length * Math.log2(10);
  if (settings.kind === 'words')
    return length * Math.log2(wordCount) + (settings.addNumber ? Math.log2(100) : 0);
  const size = activeSets(settings).reduce(
    (sum, set) => sum + poolFor(set, settings.avoidLookAlikes).length,
    0,
  );
  return length * Math.log2(size);
}

export type Level = 0 | 1 | 2 | 3;
export function levelFromBits(bits: number): Level {
  if (bits < 40) return 0;
  if (bits < 60) return 1;
  if (bits < 80) return 2;
  return 3;
}

export function isSettings(value: unknown): value is Settings {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<Settings>;
  return (
    (v.kind === 'chars' || v.kind === 'words' || v.kind === 'pin') &&
    typeof v.length === 'number' &&
    typeof v.sets === 'object' &&
    v.sets !== null &&
    CHAR_SET_IDS.every((id) => typeof v.sets?.[id] === 'boolean') &&
    typeof v.avoidLookAlikes === 'boolean' &&
    ['-', ' ', '.', '_'].includes(v.separator as string) &&
    typeof v.capitalise === 'boolean' &&
    typeof v.addNumber === 'boolean'
  );
}

/** Seconds split into the largest whole unit, for "about 3 years" style labels. */
export type Duration =
  | { unit: 'instant' }
  | { unit: 'centuries' }
  | { unit: 'seconds' | 'minutes' | 'hours' | 'days' | 'months' | 'years'; count: number };

export function humanDuration(seconds: number): Duration {
  if (!Number.isFinite(seconds) || seconds >= 100 * 31_536_000) return { unit: 'centuries' };
  if (seconds < 1) return { unit: 'instant' };
  const units = [
    ['years', 31_536_000],
    ['months', 2_592_000],
    ['days', 86_400],
    ['hours', 3_600],
    ['minutes', 60],
    ['seconds', 1],
  ] as const;
  for (const [unit, size] of units) {
    if (seconds >= size) return { unit, count: Math.floor(seconds / size) };
  }
  return { unit: 'instant' };
}
