import type { FontsResponse } from '../src/shared/api';
import {
  collectFamilies,
  type FontUse,
  familyFromFile,
  formatOf,
  type ParsedCss,
  parseCss,
  parseHtml,
  usageOf,
  type Variables,
} from './fontParse';
import { fail, json, readLimited } from './http';
import { FetchBlocked, publicUrl, safeFetch } from './safeFetch';

const FONT_LIMITS = {
  totalBytes: 4 * 1024 * 1024,
  pageBytes: 1024 * 1024,
  stylesheets: 30,
  importDepth: 2,
};

/** Read a page's public HTML and CSS and list the web fonts it declares. Font files are never fetched. */
export async function handleFonts(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  const target = publicUrl(new URL(request.url).searchParams.get('url') ?? '');
  if (!target) return fail('bad-request', 400);

  let budget = FONT_LIMITS.totalBytes;
  let truncated = false;
  const read = async (url: URL, accept: string, cap: number) => {
    const response = await safeFetch(url, { accept, fetcher });
    if (!response.ok) return null;
    const text = await readLimited(response, Math.min(cap, budget));
    if (text === null) {
      truncated = true;
      return null;
    }
    budget -= text.length;
    return { text, finalUrl: response.url || url.toString() };
  };

  let page: { text: string; finalUrl: string } | null;
  try {
    page = await read(target, 'text/html,application/xhtml+xml', FONT_LIMITS.pageBytes);
  } catch (error) {
    return fail(error instanceof FetchBlocked ? 'blocked' : 'upstream', 502);
  }
  if (!page) return fail(truncated ? 'too-large' : 'not-found', 502);

  const html = parseHtml(page.text, page.finalUrl);
  const faces: ParsedCss['faces'] = [];
  const uses: FontUse[] = [];
  const variables: Variables = { root: new Map(), scoped: new Map() };
  const merge = (parsed: ParsedCss) => {
    faces.push(...parsed.faces);
    uses.push(...parsed.uses);
    for (const [name, value] of parsed.variables.root) variables.root.set(name, value);
    for (const [name, value] of parsed.variables.scoped)
      if (!variables.scoped.has(name)) variables.scoped.set(name, value);
  };

  const queue: { url: string; depth: number }[] = [];
  for (const css of html.inline) {
    const parsed = parseCss(css, html.base);
    merge(parsed);
    for (const url of parsed.imports) queue.push({ url, depth: 1 });
  }
  for (const url of html.stylesheets) queue.push({ url, depth: 0 });

  const seen = new Set<string>();
  let fetched = 0;
  while (queue.length) {
    const batch = queue.splice(0, 4).filter(({ url }) => !seen.has(url));
    for (const { url } of batch) seen.add(url);
    if (fetched + batch.length > FONT_LIMITS.stylesheets || budget <= 0) {
      truncated = true;
      break;
    }
    fetched += batch.length;
    const results = await Promise.allSettled(
      batch.map(async ({ url, depth }) => {
        const safe = publicUrl(url);
        if (!safe) return null;
        const sheet = await read(safe, 'text/css,*/*;q=0.1', FONT_LIMITS.pageBytes);
        return sheet ? { parsed: parseCss(sheet.text, sheet.finalUrl), depth } : null;
      }),
    );
    for (const result of results) {
      if (result.status !== 'fulfilled' || !result.value) continue;
      merge(result.value.parsed);
      if (result.value.depth < FONT_LIMITS.importDepth) {
        for (const url of result.value.parsed.imports) queue.push({ url, depth: result.value.depth + 1 });
      }
    }
  }

  // Fonts the page preloads but no stylesheet we read declares (scan limits, or CSS added by script).
  const declared = new Set(faces.map(({ face }) => face.url));
  for (const url of html.preloads) {
    if (declared.has(url) || !publicUrl(url)) continue;
    const family = familyFromFile(url);
    if (family) faces.push({ family, face: { weight: '400', style: 'normal', format: formatOf(url), url } });
  }

  const body: FontsResponse = {
    page: page.finalUrl,
    families: collectFamilies(faces, usageOf(uses, variables)),
    stylesheets: fetched,
    truncated,
  };
  return json(body, { cache: 'private, max-age=600' });
}
