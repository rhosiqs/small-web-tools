/** Walks a folder: sizes, line counts, .gitignore and skip rules, file types. */
import ignore, { type Ignore } from 'ignore';
import type { SourceDir, SourceEntry } from './source';

interface FileNode {
  kind: 'file';
  name: string;
  path: string;
  size: number;
  /** Line count for text files; null for binary or very large files. */
  lines: number | null;
  type: TypeId;
}

export interface DirNode {
  kind: 'dir';
  name: string;
  path: string;
  size: number;
  lines: number | null;
  files: number;
  children: TreeNode[];
}

export type TreeNode = FileNode | DirNode;

const TYPE_IDS = [
  'typescript',
  'javascript',
  'json',
  'css',
  'html',
  'markdown',
  'python',
  'images',
  'fonts',
  'media',
  'other',
] as const;
export type TypeId = (typeof TYPE_IDS)[number];

interface TypeStat {
  type: TypeId;
  files: number;
  size: number;
  lines: number;
}

export interface ScanResult {
  root: DirNode;
  files: number;
  folders: number;
  lines: number;
  size: number;
  largest: FileNode | null;
  types: TypeStat[];
  /** Skipped entries; `names` holds the first few, folders with a trailing slash. */
  skipped: { folders: number; files: number; names: string[] };
  truncated: boolean;
}

export interface ScanOptions {
  skip: string[];
  gitignore: boolean;
  limit: number;
  signal?: AbortSignal;
  onProgress?: (files: number) => void;
}

export const DEFAULT_SKIP = ['node_modules', '.git', 'dist'];
export const FILE_LIMIT = 1000;
const MAX_LINE_BYTES = 8 * 1024 * 1024;
const POOL = 8;

const TYPE_OF: Record<string, TypeId> = {};
const register = (type: TypeId, exts: string) => {
  for (const ext of exts.split(' ')) TYPE_OF[ext] = type;
};
register('typescript', 'ts tsx mts cts');
register('javascript', 'js jsx mjs cjs');
register('json', 'json jsonc json5 webmanifest');
register('css', 'css scss sass less styl');
register('html', 'html htm xhtml vue svelte astro');
register('markdown', 'md mdx markdown rst txt');
register('python', 'py pyi ipynb');
register('images', 'png jpg jpeg gif webp avif svg ico bmp tif tiff heic psd');
register('fonts', 'woff woff2 ttf otf eot');
register('media', 'mp3 mp4 wav flac ogg webm mov m4a aac mkv');

const TEXT_EXT = new Set(
  (
    'ts tsx mts cts js jsx mjs cjs json jsonc json5 css scss sass less styl html htm xhtml vue svelte astro md mdx ' +
    'markdown rst txt py pyi rb go rs java kt kts swift c h cc cpp hpp cs php sh bash zsh fish ps1 bat cmd sql ' +
    'yml yaml toml ini cfg conf env xml svg csv tsv lock gradle properties r lua dart scala ex exs erl hs clj ' +
    'graphql gql proto tf hcl dockerfile makefile gitignore gitattributes editorconfig npmrc nvmrc prettierrc ' +
    'eslintrc babelrc webmanifest map'
  ).split(' '),
);

function extension(name: string): string {
  const lower = name.toLowerCase();
  const dot = lower.lastIndexOf('.');
  if (dot <= 0) return lower.startsWith('.') ? lower.slice(1) : lower;
  return lower.slice(dot + 1);
}

export const typeOf = (name: string): TypeId => TYPE_OF[extension(name)] ?? 'other';

/** Lines in a text buffer, or null when it looks binary (contains NUL in the first 8 KB). */
export function countLines(bytes: Uint8Array): number | null {
  if (!bytes.length) return 0;
  const head = bytes.subarray(0, 8192);
  if (head.includes(0)) return null;
  let lines = 0;
  for (const byte of bytes) if (byte === 10) lines += 1;
  return bytes[bytes.length - 1] === 10 ? lines : lines + 1;
}

interface Rules {
  base: string;
  ig: Ignore;
}

function ignored(rules: Rules[], path: string, isDir: boolean): boolean {
  for (const { base, ig } of rules) {
    if (base && !path.startsWith(`${base}/`)) continue;
    const rel = base ? path.slice(base.length + 1) : path;
    if (rel && ig.ignores(isDir ? `${rel}/` : rel)) return true;
  }
  return false;
}

async function pool<T>(items: T[], size: number, run: (item: T) => Promise<void>) {
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++] as T;
      await run(item);
    }
  });
  await Promise.all(workers);
}

export async function scanFolder(source: SourceDir, options: ScanOptions): Promise<ScanResult> {
  const skip = new Set(options.skip);
  const skipped = { folders: 0, files: 0, names: [] as string[] };
  const note = (name: string) => {
    if (skipped.names.length < 6 && !skipped.names.includes(name)) skipped.names.push(name);
  };
  let files = 0;
  let folders = 0;
  let truncated = false;
  const allFiles: FileNode[] = [];

  const walk = async (dir: SourceDir, path: string, inherited: Rules[]): Promise<DirNode> => {
    options.signal?.throwIfAborted();
    const node: DirNode = { kind: 'dir', name: dir.name, path, size: 0, lines: null, files: 0, children: [] };
    const entries = await dir.list();
    let rules = inherited;
    if (options.gitignore) {
      const gitignore = entries.find((entry) => entry.kind === 'file' && entry.name === '.gitignore');
      if (gitignore?.kind === 'file') {
        const text = await (await gitignore.file()).text();
        rules = [...inherited, { base: path, ig: ignore().add(text) }];
      }
    }
    const subdirs: SourceDir[] = [];
    const fileEntries: Extract<SourceEntry, { kind: 'file' }>[] = [];
    for (const entry of entries) {
      const childPath = path ? `${path}/${entry.name}` : entry.name;
      if (entry.kind === 'dir') {
        if (skip.has(entry.name) || ignored(rules, childPath, true)) {
          skipped.folders += 1;
          note(`${entry.name}/`);
        } else subdirs.push(entry);
      } else if (skip.has(entry.name) || ignored(rules, childPath, false)) {
        skipped.files += 1;
        note(entry.name);
      } else fileEntries.push(entry);
    }
    const room = Math.max(0, options.limit - files);
    if (fileEntries.length > room) truncated = true;
    const taken = fileEntries.slice(0, room);
    files += taken.length;
    const fileNodes: FileNode[] = [];
    await pool(taken, POOL, async (entry) => {
      options.signal?.throwIfAborted();
      const file = await entry.file();
      const ext = extension(entry.name);
      let lines: number | null = null;
      if (file.size <= MAX_LINE_BYTES && (TEXT_EXT.has(ext) || file.size <= 1024 * 1024)) {
        lines = countLines(new Uint8Array(await file.arrayBuffer()));
      }
      fileNodes.push({
        kind: 'file',
        name: entry.name,
        path: path ? `${path}/${entry.name}` : entry.name,
        size: file.size,
        lines,
        type: typeOf(entry.name),
      });
      options.onProgress?.(files);
    });
    for (const sub of subdirs) {
      if (files >= options.limit) {
        truncated = true;
        break;
      }
      folders += 1;
      node.children.push(await walk(sub, path ? `${path}/${sub.name}` : sub.name, rules));
    }
    node.children.push(...fileNodes);
    allFiles.push(...fileNodes);
    for (const child of node.children) {
      node.size += child.size;
      node.files += child.kind === 'file' ? 1 : child.files;
      if (child.lines !== null) node.lines = (node.lines ?? 0) + child.lines;
    }
    return node;
  };

  const root = await walk(source, '', []);
  const stats = new Map<TypeId, TypeStat>();
  let largest: FileNode | null = null;
  for (const file of allFiles) {
    const stat = stats.get(file.type) ?? { type: file.type, files: 0, size: 0, lines: 0 };
    stat.files += 1;
    stat.size += file.size;
    stat.lines += file.lines ?? 0;
    stats.set(file.type, stat);
    if (!largest || file.size > largest.size) largest = file;
  }
  return {
    root,
    files,
    folders,
    lines: root.lines ?? 0,
    size: root.size,
    largest,
    types: [...stats.values()].sort((a, b) => b.size - a.size),
    skipped,
    truncated,
  };
}

export type SortKey = 'name' | 'lines' | 'size';

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Folders first, then by the chosen key (name ascending, numbers descending). */
export function sortChildren(children: TreeNode[], key: SortKey): TreeNode[] {
  return [...children].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
    if (key === 'lines') return (b.lines ?? -1) - (a.lines ?? -1) || a.name.localeCompare(b.name);
    if (key === 'size') return b.size - a.size || a.name.localeCompare(b.name);
    return byName.compare(a.name, b.name);
  });
}

export type Guide = '│   ' | '    ' | '├── ' | '└── ';

export interface TreeRow {
  /** The branch lines in front of the name, one entry per level, such as `│   ` then `└── `. */
  guides: Guide[];
  /** Folders end with a slash. */
  name: string;
  dir: boolean;
  path: string;
}

/** The lines of the tree, the same shape as the `tree` command prints. */
export function treeRows(root: DirNode, key: SortKey = 'name'): TreeRow[] {
  const rows: TreeRow[] = [{ guides: [], name: `${root.name}/`, dir: true, path: '' }];
  const walk = (node: DirNode, prefix: Guide[]) => {
    const children = sortChildren(node.children, key);
    children.forEach((child, index) => {
      const last = index === children.length - 1;
      const dir = child.kind === 'dir';
      rows.push({
        guides: [...prefix, last ? '└── ' : '├── '],
        name: dir ? `${child.name}/` : child.name,
        dir,
        path: child.path,
      });
      if (dir) walk(child, [...prefix, last ? '    ' : '│   ']);
    });
  };
  walk(root, []);
  return rows;
}

/** The tree as plain text, for copying and the .txt file. */
export function treeText(root: DirNode, key: SortKey = 'name'): string {
  return treeRows(root, key)
    .map((row) => `${row.guides.join('')}${row.name}\n`)
    .join('');
}

const escapeXml = (value: string) =>
  value.replace(
    /[<>&"]/g,
    (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[char] ?? char,
  );

/** The same tree as an SVG picture, for slides and docs. */
export function treeSvg(root: DirNode, key: SortKey = 'name'): string {
  const rows = treeRows(root, key);
  const lineHeight = 22;
  const width = Math.max(
    320,
    Math.max(...rows.map((row) => row.guides.length * 4 + row.name.length)) * 8.4 + 48,
  );
  const height = rows.length * lineHeight + 32;
  const text = rows
    .map(
      ({ guides, name, dir }, index) =>
        `<text x="24" y="${28 + index * lineHeight}"><tspan fill="#A8A29E">${guides.join('')}</tspan><tspan fill="${dir ? '#C2410C' : '#1C1B18'}"${dir ? ' font-weight="700"' : ''}>${escapeXml(name)}</tspan></text>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(width)}" height="${height}" viewBox="0 0 ${Math.ceil(width)} ${height}"><rect width="100%" height="100%" rx="12" fill="#F6F5F1"/><g font-family="JetBrains Mono, ui-monospace, Menlo, Consolas, monospace" font-size="14" xml:space="preserve">${text}</g></svg>`;
}
