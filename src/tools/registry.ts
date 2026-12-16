import type { IconName } from '@/components/ui/Icon';

export const CATEGORIES = ['make', 'text', 'convert', 'files', 'bio'] as const;
export type CategoryId = (typeof CATEGORIES)[number];

export const CATEGORY_ICON: Record<CategoryId, IconName> = {
  make: 'qr',
  text: 'text',
  convert: 'hash',
  files: 'folder',
  bio: 'dna',
};

/** Where a tool's data goes: only in the browser, through our server, or both (opt-in server step). */
export type Runs = 'local' | 'server' | 'mixed';

interface ToolSpec {
  id: string;
  path: `/${string}`;
  category: CategoryId;
  icon: IconName;
  runs: Runs;
}

// Order is the order on the home grid: grouped by category, then by expected use.
export const TOOLS = [
  { id: 'qr', path: '/qr', category: 'make', icon: 'qr', runs: 'local' },
  { id: 'scan', path: '/scan', category: 'make', icon: 'scan', runs: 'local' },
  { id: 'password', path: '/password', category: 'make', icon: 'key', runs: 'local' },
  { id: 'random', path: '/random', category: 'make', icon: 'dice', runs: 'local' },
  { id: 'markdown', path: '/markdown', category: 'text', icon: 'markdown', runs: 'local' },
  { id: 'text', path: '/text', category: 'text', icon: 'case', runs: 'local' },
  { id: 'words', path: '/words', category: 'text', icon: 'lines', runs: 'local' },
  { id: 'encode', path: '/encode', category: 'text', icon: 'code', runs: 'local' },
  { id: 'mermaid', path: '/mermaid', category: 'text', icon: 'flow', runs: 'local' },
  { id: 'number', path: '/number', category: 'convert', icon: 'hash', runs: 'local' },
  { id: 'color', path: '/color', category: 'convert', icon: 'palette', runs: 'local' },
  { id: 'currency', path: '/currency', category: 'convert', icon: 'coin', runs: 'mixed' },
  { id: 'date', path: '/date', category: 'convert', icon: 'calendar', runs: 'local' },
  { id: 'ip', path: '/ip', category: 'files', icon: 'globe', runs: 'server' },
  { id: 'fonts', path: '/fonts', category: 'files', icon: 'font', runs: 'server' },
  { id: 'image-meta', path: '/image-meta', category: 'files', icon: 'image', runs: 'local' },
  { id: 'doc-meta', path: '/doc-meta', category: 'files', icon: 'file', runs: 'local' },
  { id: 'media', path: '/media', category: 'files', icon: 'music', runs: 'local' },
  { id: 'folder', path: '/folder', category: 'files', icon: 'folder', runs: 'local' },
  { id: 'svg-png', path: '/svg-png', category: 'files', icon: 'convert', runs: 'local' },
  { id: 'dna', path: '/dna', category: 'bio', icon: 'dna', runs: 'local' },
  { id: 'codon', path: '/codon', category: 'bio', icon: 'grid', runs: 'local' },
  { id: 'phred', path: '/phred', category: 'bio', icon: 'chart', runs: 'local' },
] as const satisfies readonly ToolSpec[];

export type ToolDef = (typeof TOOLS)[number];

export type ToolId = (typeof TOOLS)[number]['id'];

export const TOOL_IDS: readonly ToolId[] = TOOLS.map((tool) => tool.id);

const byId = new Map<string, ToolDef>(TOOLS.map((tool) => [tool.id, tool]));

export function getTool(id: string): ToolDef | undefined {
  return byId.get(id);
}

export function isToolId(value: unknown): value is ToolId {
  return typeof value === 'string' && byId.has(value);
}
