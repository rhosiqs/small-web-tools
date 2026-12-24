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
