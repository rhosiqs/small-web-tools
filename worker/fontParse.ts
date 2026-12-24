import type { FontFaceInfo, FontFamilyInfo, FontRole } from '../src/shared/api';

/** Remove comments so declarations inside them are not picked up. */
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

function resolve(base: string, relative: string): string | null {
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
    // An unquoted name may escape characters: Source Sans\ 3.
    .replace(/\\([^0-9a-f])/gi, '$1')
    .trim();

/** First family in a font-family list, without quotes. */
function firstFamily(value: string): string {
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
  /** Custom properties. `root` holds those set for the whole page, `scoped` the rest. */
  variables: Variables;
  /** Rules that set a font. A variable they use may be defined in another stylesheet. */
  uses: FontUse[];
}

export interface Variables {
  root: Map<string, string>;
  scoped: Map<string, string>;
}

export interface FontUse {
  selector: string;
  property: 'font' | 'font-family';
  value: string;
}

/** Tested against the element a selector ends in: `.prose h2` is a heading, not body text. */
const ROLE_SELECTORS: [FontRole, RegExp][] = [
  ['code', /(^|\()(code|pre|samp|tt)\b|\.(mono|code)/i],
  ['headings', /(^|\()h[1-6]\b|\.(h[1-6]|heading|title|display)|[-_](h[1-6]|heading|title|display)(?!\w)/i],
  ['body', /(^|\()(html|body|p)\b|:root\b|^\*$|\.(body|prose)(?!\w)|[-_](body|prose)(?!\w)/i],
];

const ROOT_SELECTOR = /^(:root|:host|html|body|\*)$/i;

/** Longest value kept while filling in variables, so nested ones cannot grow without end. */
const VALUE_MAX = 1000;

/** Fill in var() references, nested ones and fallbacks included. Unknown variables stay as they are. */
export function resolveVariables(value: string, variables: Variables): string {
  let current = value;
  for (let depth = 0; depth < 10 && current.includes('var('); depth += 1) {
    const next = current.replace(
      /var\(\s*(--[^\s,()]+)\s*(?:,([^()]*))?\)/gi,
      (reference, name: string, fallback?: string) =>
        variables.root.get(name) ?? variables.scoped.get(name) ?? (fallback?.trim() || reference),
    );
    if (next === current || next.length > VALUE_MAX) break;
    current = next;
  }
  return current;
}

/** Which families (lower case) the rules apply, and where: headings, body text, code. */
export function usageOf(uses: FontUse[], variables: Variables): Map<string, Set<FontRole>> {
  const usage = new Map<string, Set<FontRole>>();
  for (const { selector, property, value } of uses) {
    // Fonts of ::before and ::after are mostly icons, so they say nothing about the element's text.
    const subjects = selector
      .split(',')
      .map(
        (part) =>
          part
            .trim()
            .split(/[\s>+~]+/)
            .pop() ?? '',
      )
      .filter((subject) => !/:(before|after)$/i.test(subject));
    const roles = ROLE_SELECTORS.filter(([, pattern]) => subjects.some((subject) => pattern.test(subject)));
    if (!roles.length) continue;
    const resolved = resolveVariables(value, variables);
    // In the `font` shorthand the family list follows the size (and optional /line-height). A size
    // computed by clamp() or calc() counts as any other size.
    const list =
      property === 'font-family'
        ? resolved
        : /^(?:.*\s)?[\d.]+(?:px|em|rem|%|pt|vw|vh|ex|ch)?(?:\/\S+)?\s+(.+)$/.exec(
            resolved.replace(/\b(?:clamp|calc|min|max)\((?:[^()]|\([^()]*\))*\)/gi, '1px'),
          )?.[1];
    const family = list ? firstFamily(list).toLowerCase() : '';
    if (!family || GENERIC.has(family) || family.startsWith('var(')) continue;
    const found = usage.get(family) ?? new Set<FontRole>();
    for (const [role] of roles) found.add(role);
    usage.set(family, found);
  }
  return usage;
}

/**
 * Custom properties a rule sets that could name a font. Plain string search: large sites define
 * thousands, mostly colours and sizes, and matching each with a pattern tripled the scan's CPU time.
 */
function variablesIn(block: string): [string, string][] {
  const found: [string, string][] = [];
  for (const declared of block.split(';')) {
    const start = declared.indexOf('--');
    const colon = declared.indexOf(':', start);
    // Before a property name there is only white space; anything else is a var(--x) in a value.
    if (start < 0 || colon < 0 || (start > 0 && declared.slice(0, start).trim())) continue;
    const value = declared.slice(colon + 1).trim();
    if (!value || value.length > VALUE_MAX || value.startsWith('#') || value.startsWith('rgb')) continue;
    const name = declared.slice(start, colon).trim();
    // Tailwind's `--f: var(--f)` passes on a value set elsewhere; on its own it means nothing.
    if (value.startsWith('var(') && value.replace(/\s/g, '').startsWith(`var(${name})`)) continue;
    found.push([name, value]);
  }
  return found;
}

/** Pull @font-face rules, @import targets, variables and font rules out of one stylesheet. */
export function parseCss(css: string, baseUrl: string): ParsedCss {
  const text = stripComments(css);
  const faces: ParsedCss['faces'] = [];
  const imports: string[] = [];
  const variables: Variables = { root: new Map(), scoped: new Map() };
  const uses: FontUse[] = [];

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
    if (block.includes('--')) {
      // As in the cascade, the last page-wide value wins. Of the others the first is as good as any.
      const pageWide = selector.split(',').some((part) => ROOT_SELECTOR.test(part.trim()));
      for (const [name, value] of variablesIn(block)) {
        if (pageWide) variables.root.set(name, value);
        else if (!variables.scoped.has(name)) variables.scoped.set(name, value);
      }
    }
    const family = declaration(block, 'font-family');
    const shorthand = declaration(block, 'font');
    if (family) uses.push({ selector, property: 'font-family', value: family });
    else if (shorthand) uses.push({ selector, property: 'font', value: shorthand });
  }
  return { faces, imports, variables, uses };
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
