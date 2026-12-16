import type { TFunction } from 'i18next';
import i18n from '@/i18n';
import { TOOLS, type ToolDef } from '@/tools/registry';

function normalize(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

interface Indexed {
  tool: ToolDef;
  names: string[];
  keywords: string;
}

let cache: Indexed[] | null = null;

function index(): Indexed[] {
  if (cache) return cache;
  const en = i18n.getFixedT('en') as TFunction;
  const zh = i18n.getFixedT('zh-TW') as TFunction;
  cache = TOOLS.map((tool) => {
    const id = tool.id;
    const names = [en(`tools.${id}.name`), zh(`tools.${id}.name`)].map(normalize);
    const keywords = normalize(
      [
        tool.id,
        en(`tools.${id}.keywords`),
        zh(`tools.${id}.keywords`),
        en(`categories.${tool.category}`),
        zh(`categories.${tool.category}`),
      ].join(' '),
    );
    return { tool, names, keywords };
  });
  return cache;
}

/** Tools matching a query in either language, best matches first. */
export function searchTools(query: string): ToolDef[] {
  const q = normalize(query);
  if (!q) return [...TOOLS] as ToolDef[];
  const terms = q.split(' ');
  const scored: { tool: ToolDef; score: number }[] = [];
  for (const entry of index()) {
    const haystack = `${entry.names.join(' ')} ${entry.keywords}`;
    if (!terms.every((term) => haystack.includes(term))) continue;
    let score = 1;
    if (entry.names.some((name) => name.startsWith(q))) score = 4;
    else if (entry.names.some((name) => name.split(/[\s/&]+/).some((word) => word.startsWith(q)))) score = 3;
    else if (entry.names.some((name) => name.includes(q))) score = 2;
    scored.push({ tool: entry.tool, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((item) => item.tool);
}
