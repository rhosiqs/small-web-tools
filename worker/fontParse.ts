import type { FontFaceInfo, FontFamilyInfo, FontRole } from '../src/shared/api';

/** Remove comments so declarations inside them are not picked up. */
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

export function resolve(base: string, relative: string): string | null {
  try {
    const url = new URL(relative.trim(), base);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

const unquote = (value: string) =>
  value
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .trim();

/** First family in a font-family list, without quotes. */
export function firstFamily(value: string): string {
  return unquote(value.split(',')[0] ?? '');
}

const GENERIC = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'inherit',
  'initial',
  'unset',
  '-apple-system',
  'blinkmacsystemfont',
]);

function declaration(block: string, property: string): string | undefined {
  const match = new RegExp(`(?:^|[;{\\s])${property}\\s*:\\s*([^;}]+)`, 'i').exec(block);
  return match?.[1]?.trim();
}

export function formatOf(url: string, declared?: string): string {
  const fromDeclared = declared ? unquote(declared).toLowerCase() : '';
  if (fromDeclared)
    return fromDeclared
      .replace(/-variations$/, '')
      .replace('truetype', 'ttf')
      .replace('opentype', 'otf');
  const ext = /\.(woff2|woff|ttf|otf|eot)(?:[?#]|$)/i.exec(url)?.[1]?.toLowerCase();
  return ext ?? 'unknown';
}

export interface ParsedCss {
  faces: { family: string; face: FontFaceInfo }[];
  imports: string[];
  /** family name (lower case) to roles where a rule applies it. */
  usage: Map<string, Set<FontRole>>;
}

const ROLE_SELECTORS: [FontRole, RegExp][] = [
  ['code', /(^|[\s,>+~(])(code|pre|kbd|samp|tt)\b|\.(mono|code)/i],
  ['headings', /(^|[\s,>+~(])h[1-6]\b|\.(h[1-6]|heading|title|display)/i],
  ['body', /(^|[\s,>+~(])(html|body|p|:root)\b|^\s*\*\s*$/i],
];

/** Pull @font-face rules, @import targets and family usage out of one stylesheet. */
export function parseCss(css: string, baseUrl: string): ParsedCss {
  const text = stripComments(css);
  const faces: ParsedCss['faces'] = [];
  const imports: string[] = [];
  const usage: ParsedCss['usage'] = new Map();

  for (const match of text.matchAll(/@import\s+(?:url\(\s*)?(['"]?)([^'")\s;]+)\1\s*\)?[^;]*;/gi)) {
    const url = resolve(baseUrl, match[2]!);
    if (url) imports.push(url);
  }

  for (const match of text.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
    const block = match[1]!;
    const familyValue = declaration(block, 'font-family');
    const src = declaration(block, 'src');
    if (!familyValue || !src) continue;
    const family = unquote(familyValue);
    // Prefer the first url() source; skip local() only faces.
    const source = /url\(\s*(['"]?)([^'")]+)\1\s*\)(?:\s*format\(\s*([^)]+)\))?/i.exec(src);
    if (!source) continue;
    const raw = source[2]!;
    const url = raw.startsWith('data:') ? 'data:' : resolve(baseUrl, raw);
    if (!url) continue;
    faces.push({
      family,
      face: {
        weight: (declaration(block, 'font-weight') ?? '400').replace(/\s+/g, ' '),
        style: declaration(block, 'font-style') ?? 'normal',
        format: url === 'data:' ? 'inline' : formatOf(url, source[3]),
        url,
        unicodeRange: declaration(block, 'unicode-range'),
      },
    });
  }

  const withoutFaces = text.replace(/@font-face\s*\{[^}]*\}/gi, '');
  for (const match of withoutFaces.matchAll(/([^{}@;]+)\{([^{}]*)\}/g)) {
    const selector = match[1]!.trim();
    const block = match[2]!;
    const familyValue = declaration(block, 'font-family');
    // In the `font` shorthand the family list follows the size (and optional /line-height).
    const shorthand = declaration(block, 'font');
    const value =
      familyValue ??
      (shorthand
        ? /^(?:.*\s)?[\d.]+(?:px|em|rem|%|pt|vw|vh|ex|ch)?(?:\/\S+)?\s+(.+)$/.exec(shorthand)?.[1]
        : undefined);
    if (!value) continue;
    const family = firstFamily(value);
    if (!family || GENERIC.has(family.toLowerCase()) || family.startsWith('var(')) continue;
    const roles = usage.get(family.toLowerCase()) ?? new Set<FontRole>();
    for (const [role, pattern] of ROLE_SELECTORS) if (pattern.test(selector)) roles.add(role);
    usage.set(family.toLowerCase(), roles);
  }
  return { faces, imports, usage };
}

/** Colour-theme, print and RTL variants rarely declare fonts; they are read last. */
const VARIANT_SHEET =
  /(?:^|[/_.-])(?:light|dark|dimmed|high[_-]?contrast|colou?rblind|tritanopia|protanopia|deuteranopia|print|rtl)(?=[_.-])/i;

/** Stylesheet links, font preloads and inline <style> blocks from a page's HTML. */
export function parseHtml(
  html: string,
  baseUrl: string,
): { stylesheets: string[]; preloads: string[]; inline: string[]; base: string } {
  const baseHref = /<base\s[^>]*href\s*=\s*(['"])([^'"]+)\1/i.exec(html)?.[2];
  const base = (baseHref && resolve(baseUrl, baseHref)) || baseUrl;
  const main: string[] = [];
  const variants: string[] = [];
  const preloads: string[] = [];
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0];
    const href = /\bhref\s*=\s*(['"])([^'"]+)\1/i.exec(tag)?.[2] ?? /\bhref\s*=\s*([^\s>]+)/i.exec(tag)?.[1];
    const url = href ? resolve(base, href.replace(/&amp;/g, '&')) : null;
    if (!url) continue;
    if (/\brel\s*=\s*(['"]?)[^'">]*\bpreload\b/i.test(tag) && /\bas\s*=\s*(['"]?)font\b/i.test(tag)) {
      if (!preloads.includes(url)) preloads.push(url);
      continue;
    }
    if (!/\brel\s*=\s*(['"]?)[^'">]*\bstylesheet\b/i.test(tag)) continue;
    if (main.includes(url) || variants.includes(url)) continue;
    const media = /\bmedia\s*=\s*(['"])([^'"]+)\1/i.exec(tag)?.[2] ?? '';
    const variant =
      /print|prefers-color-scheme|prefers-contrast/i.test(media) || VARIANT_SHEET.test(new URL(url).pathname);
    (variant ? variants : main).push(url);
  }
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]!);
  return { stylesheets: [...main, ...variants], preloads, inline, base };
}

/** A family name from a preloaded font file when no stylesheet names it: Inter-Bold-3f9a2c.woff2 → Inter-Bold. */
export function familyFromFile(url: string): string {
  const file = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
  return file
    .replace(/\.(woff2?|ttf|otf|eot)$/i, '')
    .replace(/[-_.](?=[a-z0-9]*\d)[a-z0-9]{6,}$/i, '')
    .trim();
}

/** Merge faces into families, dropping duplicates, and attach roles and hosts. */
export function collectFamilies(
  faces: ParsedCss['faces'],
  usage: Map<string, Set<FontRole>>,
): FontFamilyInfo[] {
  const byFamily = new Map<string, FontFamilyInfo>();
  for (const { family, face } of faces) {
    const key = family.toLowerCase();
    const entry = byFamily.get(key) ?? { family, faces: [], roles: [], hosts: [] };
    const duplicate = entry.faces.some(
      (f) => f.url === face.url && f.weight === face.weight && f.style === face.style,
    );
    if (!duplicate) entry.faces.push(face);
    if (face.url !== 'data:') {
      const host = new URL(face.url).host;
      if (!entry.hosts.includes(host)) entry.hosts.push(host);
    }
    byFamily.set(key, entry);
  }
  const order: FontRole[] = ['headings', 'body', 'code'];
  for (const [key, entry] of byFamily) {
    entry.roles = order.filter((role) => usage.get(key)?.has(role));
  }
  return [...byFamily.values()].sort((a, b) => {
    const rank = (f: FontFamilyInfo) => (f.roles.length ? order.indexOf(f.roles[0]!) : 9);
    return rank(a) - rank(b) || a.family.localeCompare(b.family);
  });
}
