import type { FontFaceInfo, FontFamilyInfo, FontRole } from '../src/shared/api';

// The pages and stylesheets read here are up to 1 MB of anyone's text, so every search below goes
// through it once. A pattern that rescans the rest of the text for each unclosed `/*`, `<link` or
// selector would keep the Worker busy for minutes.

/** Remove comments so declarations inside them are not picked up. */
function stripComments(css: string): string {
  let out = '';
  let from = 0;
  for (;;) {
    const open = css.indexOf('/*', from);
    const close = open < 0 ? -1 : css.indexOf('*/', open + 2);
    if (close < 0) return out + css.slice(from);
    out += css.slice(from, open);
    from = close + 2;
  }
}

/** Innermost `selector { block }` rules. `at` tells @font-face and other at-rules from style rules. */
function rulesIn(css: string): { selector: string; at: boolean; block: string }[] {
  const found: { selector: string; at: boolean; block: string }[] = [];
  let start = 0;
  let rule: { from: number; open: number } | null = null;
  for (const { 0: mark, index } of css.matchAll(/[{}@;]/g)) {
    if (mark === '{') rule = { from: start, open: index };
    else if (mark === '}') {
      if (rule && rule.from < rule.open)
        found.push({
          selector: css.slice(rule.from, rule.open).trim(),
          at: css[rule.from - 1] === '@',
          block: css.slice(rule.open + 1, index),
        });
      rule = null;
    }
    start = index + 1;
  }
  return found;
}

/** Targets of the @import statements. */
function importsIn(css: string): string[] {
  const found: string[] = [];
  let end = -1;
  for (const { index } of css.matchAll(/@import\s/gi)) {
    if (end < index) end = css.indexOf(';', index);
    if (end < 0) break;
    const target = /^@import\s+(?:url\(\s*)?(?:"([^'")\s;]+)"|'([^'")\s;]+)'|([^'")\s;]+))/i.exec(
      css.slice(index, end),
    );
    const url = target?.[1] ?? target?.[2] ?? target?.[3];
    if (url) found.push(url);
  }
  return found;
}

/** Attributes of every `<name …>` tag, names in lower case, and where each tag ends. */
function tagsIn(html: string, name: string): { attributes: Map<string, string>; end: number }[] {
  const found: { attributes: Map<string, string>; end: number }[] = [];
  let end = -1;
  for (const { 0: opening, index } of html.matchAll(new RegExp(`<${name}(?=[\\s/>])`, 'gi'))) {
    if (index < end) continue;
    end = html.indexOf('>', index);
    if (end < 0) break;
    const attributes = new Map<string, string>();
    for (const [, key, double, single, bare] of html
      .slice(index + opening.length, end)
      .matchAll(/([^\s=>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
      const attribute = key!.toLowerCase();
      if (!attributes.has(attribute)) attributes.set(attribute, double ?? single ?? bare ?? '');
    }
    found.push({ attributes, end });
  }
  return found;
}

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

/** The family list of a `font` shorthand: what follows the last size (and optional /line-height). */
function familiesInShorthand(value: string): string | undefined {
  const words = value.replace(/\b(?:clamp|calc|min|max)\((?:[^()]|\([^()]*\))*\)/gi, '1px').split(/\s+/);
  const size = words
    .slice(0, -1)
    .findLastIndex((word) => /^[\d.]+(?:px|em|rem|%|pt|vw|vh|ex|ch)?(?:\/\S+)?$/.test(word));
  return size < 0 ? undefined : words.slice(size + 1).join(' ');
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
    const list = property === 'font-family' ? resolved : familiesInShorthand(resolved);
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

  for (const target of new Set(importsIn(text))) {
    const url = resolve(baseUrl, target);
    if (url) imports.push(url);
  }

  const rules = rulesIn(text);
  const isFace = (rule: (typeof rules)[number]) => rule.at && rule.selector.toLowerCase() === 'font-face';
  for (const { block } of rules.filter(isFace)) {
    const familyValue = declaration(block, 'font-family');
    const src = declaration(block, 'src');
    if (!familyValue || !src) continue;
    const family = unquote(familyValue);
    // Prefer the first url() source; skip local() only faces.
    const source = /url\(\s*(?:"([^"]+)"\s*|'([^']+)'\s*|([^'"()]+))\)(?:\s*format\(([^)]+)\))?/i.exec(src);
    if (!source) continue;
    const raw = (source[1] ?? source[2] ?? source[3]!).trim();
    const url = raw.startsWith('data:') ? 'data:' : resolve(baseUrl, raw);
    if (!url) continue;
    faces.push({
      family,
      face: {
        weight: (declaration(block, 'font-weight') ?? '400').replace(/\s+/g, ' '),
        style: declaration(block, 'font-style') ?? 'normal',
        format: url === 'data:' ? 'inline' : formatOf(url, source[4]),
        url,
        unicodeRange: declaration(block, 'unicode-range'),
      },
    });
  }

  for (const { selector, block } of rules.filter((rule) => !isFace(rule))) {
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
    // No real font list is longer than this; the limit keeps reading each one cheap.
    if ((family ?? shorthand ?? '').length > VALUE_MAX) continue;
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
  const baseHref = tagsIn(html, 'base').find(({ attributes }) => attributes.get('href'));
  const base = (baseHref && resolve(baseUrl, baseHref.attributes.get('href')!)) || baseUrl;
  const main = new Set<string>();
  const variants = new Set<string>();
  const preloads = new Set<string>();
  for (const { attributes } of tagsIn(html, 'link')) {
    const href = attributes.get('href');
    const url = href ? resolve(base, href.replace(/&amp;/g, '&')) : null;
    if (!url) continue;
    const rel = (attributes.get('rel') ?? '').toLowerCase().split(/\s+/);
    if (rel.includes('preload') && attributes.get('as')?.toLowerCase() === 'font') {
      preloads.add(url);
      continue;
    }
    if (!rel.includes('stylesheet') || main.has(url) || variants.has(url)) continue;
    const variant =
      /print|prefers-color-scheme|prefers-contrast/i.test(attributes.get('media') ?? '') ||
      VARIANT_SHEET.test(new URL(url).pathname);
    (variant ? variants : main).add(url);
  }
  const inline: string[] = [];
  let read = 0;
  for (const { end } of tagsIn(html, 'style')) {
    if (end < read) continue;
    const closing = /<\/style>/gi;
    closing.lastIndex = end + 1;
    const close = closing.exec(html);
    if (!close) break;
    inline.push(html.slice(end + 1, close.index));
    read = closing.lastIndex;
  }
  return { stylesheets: [...main, ...variants], preloads: [...preloads], inline, base };
}

/** A family name from a preloaded font file when no stylesheet names it: Inter-Bold-3f9a2c.woff2 → Inter-Bold. */
export function familyFromFile(url: string): string {
  let file = new URL(url).pathname.split('/').pop() ?? '';
  try {
    file = decodeURIComponent(file);
  } catch {
    // Not valid percent-encoding (…/%E0.woff2): keep the name as it is written.
  }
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
  const seen = new Set<string>();
  for (const { family, face } of faces) {
    const key = family.toLowerCase();
    const entry = byFamily.get(key) ?? { family, faces: [], roles: [], hosts: [] };
    const id = JSON.stringify([key, face.url, face.weight, face.style]);
    if (!seen.has(id)) entry.faces.push(face);
    seen.add(id);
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
