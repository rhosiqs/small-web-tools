import type { FontFaceInfo, FontFamilyInfo } from '@/shared/api';

/** Free (Google Fonts) look-alikes for well-known fonts. Keys are lower case. */
const SIMILAR: Record<string, string[]> = {
  'helvetica neue': ['Inter', 'Arimo'],
  helvetica: ['Inter', 'Arimo'],
  arial: ['Arimo', 'Inter'],
  'sf pro': ['Inter', 'Public Sans'],
  'sf pro display': ['Inter', 'Public Sans'],
  'sf pro text': ['Inter', 'Public Sans'],
  'segoe ui': ['Open Sans', 'Noto Sans'],
  'proxima nova': ['Montserrat', 'Figtree'],
  gotham: ['Montserrat', 'Outfit'],
  avenir: ['Nunito Sans', 'Mulish'],
  'avenir next': ['Nunito Sans', 'Mulish'],
  futura: ['Jost', 'League Spartan'],
  'gill sans': ['Lato', 'Cabin'],
  circular: ['DM Sans', 'Figtree'],
  'circular std': ['DM Sans', 'Figtree'],
  graphik: ['Inter', 'Work Sans'],
  'gt america': ['Inter', 'Public Sans'],
  'gt walsheim': ['DM Sans', 'Outfit'],
  'aktiv grotesk': ['Inter', 'Archivo'],
  'neue haas grotesk': ['Inter', 'Archivo'],
  'neue haas unica': ['Inter', 'Archivo'],
  'suisse intl': ['Inter', 'Hanken Grotesk'],
  söhne: ['Inter', 'Hanken Grotesk'],
  sohne: ['Inter', 'Hanken Grotesk'],
  apercu: ['DM Sans', 'Work Sans'],
  'brandon grotesque': ['Josefin Sans', 'Raleway'],
  'mona sans': ['Hubot Sans', 'Inter'],
  geist: ['Inter', 'Manrope'],
  'geist sans': ['Inter', 'Manrope'],
  roboto: ['Inter', 'Public Sans'],
  inter: ['Roboto', 'Public Sans'],
  'plus jakarta sans': ['Manrope', 'DM Sans'],
  'open sans': ['Noto Sans', 'Lato'],
  lato: ['Source Sans 3', 'Nunito Sans'],
  montserrat: ['Raleway', 'Poppins'],
  poppins: ['Outfit', 'Montserrat'],
  'times new roman': ['Tinos', 'Libre Caslon Text'],
  times: ['Tinos', 'Libre Caslon Text'],
  georgia: ['Gelasio', 'Merriweather'],
  garamond: ['EB Garamond', 'Cormorant Garamond'],
  baskerville: ['Libre Baskerville', 'Baskervville'],
  caslon: ['Libre Caslon Text', 'EB Garamond'],
  tiempos: ['Source Serif 4', 'Newsreader'],
  'tiempos text': ['Source Serif 4', 'Newsreader'],
  publico: ['Source Serif 4', 'Lora'],
  'freight text': ['Crimson Pro', 'Lora'],
  menlo: ['JetBrains Mono', 'Fira Code'],
  monaco: ['JetBrains Mono', 'Source Code Pro'],
  consolas: ['Inconsolata', 'Source Code Pro'],
  'courier new': ['Courier Prime', 'IBM Plex Mono'],
  'sf mono': ['JetBrains Mono', 'IBM Plex Mono'],
  'jetbrains mono': ['Fira Code', 'IBM Plex Mono'],
  'fira code': ['JetBrains Mono', 'Source Code Pro'],
  'geist mono': ['JetBrains Mono', 'IBM Plex Mono'],
};

export type Kind = 'mono' | 'serif' | 'sans';

export function guessKind(family: string): Kind {
  const name = family.toLowerCase();
  if (/mono|code|consol|courier|menlo|monaco/.test(name)) return 'mono';
  if (
    /serif(?!.*sans)|times|georgia|garamond|baskerville|caslon|tiempos|publico|playfair|merriweather|lora|freight/.test(
      name,
    ) &&
    !/sans/.test(name)
  )
    return 'serif';
  return 'sans';
}

export function similarFonts(family: string): string[] {
  const known = SIMILAR[family.toLowerCase().trim()];
  if (known) return known;
  return {
    mono: ['JetBrains Mono', 'IBM Plex Mono'],
    serif: ['Source Serif 4', 'Lora'],
    sans: ['Inter', 'DM Sans'],
  }[guessKind(family)];
}

export const specimenUrl = (name: string) => `https://fonts.google.com/specimen/${name.replace(/ /g, '+')}`;

/** Script names from the first code point of each unicode-range. */
export function scriptsOf(faces: FontFaceInfo[]): string[] {
  const found = new Set<string>();
  for (const face of faces) {
    if (!face.unicodeRange) continue;
    const first = /U\+([0-9A-F?]+)/i.exec(face.unicodeRange)?.[1]?.replace(/\?/g, '0');
    if (!first) continue;
    const cp = Number.parseInt(first, 16);
    const name =
      cp < 0x100
        ? 'Latin'
        : cp < 0x250
          ? cp === 0x102
            ? 'Vietnamese'
            : 'Latin-ext'
          : cp >= 0x370 && cp < 0x400
            ? 'Greek'
            : cp >= 0x400 && cp < 0x530
              ? 'Cyrillic'
              : cp >= 0x590 && cp < 0x600
                ? 'Hebrew'
                : cp >= 0x600 && cp < 0x700
                  ? 'Arabic'
                  : cp >= 0xe00 && cp < 0xe80
                    ? 'Thai'
                    : cp >= 0x1ea0 && cp < 0x1f00
                      ? 'Vietnamese'
                      : cp >= 0xac00 && cp < 0xd7b0
                        ? 'Korean'
                        : cp >= 0x3000
                          ? 'CJK'
                          : 'Other';
    found.add(name);
  }
  return [...found];
}

export const isVariable = (face: FontFaceInfo) => /^\d+\s+\d+$/.test(face.weight.trim());

/** Weight chips like "400", "400 italic" or "200–800" for a variable range. */
export function weightChips(faces: FontFaceInfo[]): string[] {
  const chips = new Set<string>();
  for (const face of faces) {
    const weight = face.weight
      .trim()
      .replace(/^normal$/, '400')
      .replace(/^bold$/, '700')
      .replace(/\s+/, '–');
    chips.add(face.style !== 'normal' ? `${weight} ${face.style.split(' ')[0]}` : weight);
  }
  return [...chips].sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10) || a.localeCompare(b));
}

export function heaviest(faces: FontFaceInfo[]): number {
  const weights = faces.flatMap((face) =>
    face.weight.split(/\s+/).map((w) => (w === 'bold' ? 700 : Number(w) || 400)),
  );
  return Math.max(400, ...weights.filter((w) => w <= 800));
}

export function familyCss(families: FontFamilyInfo[]): string {
  return families
    .flatMap((family) =>
      family.faces
        .filter((face) => face.url !== 'data:')
        .map((face) =>
          [
            '@font-face {',
            `  font-family: '${family.family.replace(/'/g, "\\'")}';`,
            `  src: url('${face.url}')${face.format !== 'unknown' ? ` format('${face.format}')` : ''};`,
            `  font-weight: ${face.weight};`,
            `  font-style: ${face.style};`,
            face.unicodeRange ? `  unicode-range: ${face.unicodeRange};` : '',
            '  font-display: swap;',
            '}',
          ]
            .filter(Boolean)
            .join('\n'),
        ),
    )
    .join('\n\n');
}
