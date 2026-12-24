import type { FontFaceInfo } from '@/shared/api';

/** Whether a unicode-range descriptor includes a code point. No range means every character. */
export function inRange(range: string | undefined, codePoint: number): boolean {
  if (!range) return true;
  return range.split(',').some((part) => {
    const match = /^\s*U\+([0-9A-F?]+)(?:-([0-9A-F]+))?\s*$/i.exec(part);
    if (!match) return false;
    const low = Number.parseInt(match[1]!.replace(/\?/g, '0'), 16);
    const high = Number.parseInt(match[2] ?? match[1]!.replace(/\?/g, 'F'), 16);
    return codePoint >= low && codePoint <= high;
  });
}

/** How far a face's weight, or weight range, is from the wanted weight. */
function weightDistance(face: FontFaceInfo, wanted: number): number {
  const weights = face.weight
    .trim()
    .split(/\s+/)
    .map((weight) => (weight === 'bold' ? 700 : Number(weight) || 400));
  const low = Math.min(...weights);
  const high = Math.max(...weights);
  return wanted < low ? low - wanted : wanted > high ? wanted - high : 0;
}

/**
 * The files a text needs, chosen as the browser would. Large fonts are split into many files, each
 * with some of the characters (`unicode-range`), so the first files may hold none of the text.
 * `missing` is true when the site declares no file for some of the characters.
 */
export function facesForText(
  faces: FontFaceInfo[],
  text: string,
  weight: number,
): { faces: FontFaceInfo[]; missing: boolean } {
  const loadable = faces.filter((face) => face.url !== 'data:');
  const upright = loadable.filter((face) => face.style === 'normal');
  const styled = upright.length ? upright : loadable;
  const nearest = Math.min(...styled.map((face) => weightDistance(face, weight)));
  // When ranges overlap, the rule declared last wins.
  const candidates = styled.filter((face) => weightDistance(face, weight) === nearest).reverse();
  const picked = new Set<FontFaceInfo>();
  let missing = false;
  for (const char of new Set(text.replace(/\s/g, ''))) {
    const face = candidates.find((candidate) => inRange(candidate.unicodeRange, char.codePointAt(0)!));
    if (face) picked.add(face);
    else missing = true;
  }
  return { faces: [...picked], missing };
}

/** Whether a family's files are parts of the same style, split by character. */
export function isSplit(faces: FontFaceInfo[]): boolean {
  const styles = new Set(faces.map((face) => `${face.weight}|${face.style}`));
  return faces.length > styles.size && faces.some((face) => face.unicodeRange);
}

/** The name a font file is saved under: the last part of its address. */
export function fileNameOf(url: string): string {
  const path = url.split(/[?#]/, 1)[0]!;
  const name = path.slice(path.lastIndexOf('/') + 1);
  try {
    return decodeURIComponent(name) || url;
  } catch {
    return name;
  }
}

/** Rare Chinese characters that many devices have no font for. */
const isRare = (code: number) => (code >= 0x3400 && code < 0x4e00) || code > 0xffff;

/** The first few characters a file holds: common letters, then rare ones, then symbols. */
export function sampleOf(range: string | undefined, count = 8): string {
  const common: string[] = [];
  const rare: string[] = [];
  const symbols: string[] = [];
  for (const part of range?.split(',') ?? []) {
    const match = /^\s*U\+([0-9A-F?]+)(?:-([0-9A-F]+))?\s*$/i.exec(part);
    if (!match) continue;
    const low = Number.parseInt(match[1]!.replace(/\?/g, '0'), 16);
    const high = Number.parseInt(match[2] ?? match[1]!.replace(/\?/g, 'F'), 16);
    // Letters sit within the first 128 characters of any block that has them.
    for (let code = low; code <= Math.min(high, low + 127, 0x10ffff) && common.length < count; code += 1) {
      if (code >= 0xd800 && code <= 0xdfff) continue;
      const char = String.fromCodePoint(code);
      if (/\p{L}/u.test(char)) (isRare(code) ? rare : common).push(char);
      else if (/[\p{N}\p{P}\p{S}]/u.test(char)) symbols.push(char);
    }
    if (common.length >= count) break;
  }
  return [...common, ...rare, ...symbols].slice(0, count).join('');
}
