import {
  type DragEvent,
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Banner, EmptyResult, Spinner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { Check } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Segmented } from '@/components/ui/Segmented';
import { Stats } from '@/components/ui/Stats';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { safeFileName, saveText } from '@/lib/download';
import { formatSize } from '@/lib/format';
import { useStored } from '@/lib/useStored';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import {
  DEFAULT_SKIP,
  type DirNode,
  FILE_LIMIT,
  type Guide,
  type ScanResult,
  type SortKey,
  scanFolder,
  sortChildren,
  type TreeNode,
  type TypeId,
  treeRows,
  treeSvg,
  treeText,
} from './scan';
import { fromDrop, fromFileList, pickFolder, type SourceDir } from './source';

registerStrings('folder', en, zh);

interface Project {
  id: number;
  source: SourceDir;
  result: ScanResult | null;
}

const TYPE_COLOURS: Record<TypeId, string> = {
  typescript: '#2563EB',
  javascript: '#CA8A04',
  json: '#0F766E',
  css: '#C2410C',
  html: '#DC2626',
  markdown: '#7C3AED',
  python: '#0891B2',
  images: '#15803D',
  fonts: '#92400E',
  media: '#DB2777',
  other: '#78716C',
};
const VISIBLE_CHILDREN = 50;
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
type View = 'tree' | 'table';
const isNames = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');
let nextId = 1;

/** Folders open by default: the top two levels. */
function initialOpen(root: DirNode): Set<string> {
  const open = new Set<string>();
  for (const child of root.children) {
    if (child.kind !== 'dir') continue;
    open.add(child.path);
  }
  return open;
}

function allDirs(node: DirNode, into = new Set<string>()): Set<string> {
  for (const child of node.children) {
    if (child.kind === 'dir') {
      into.add(child.path);
      allDirs(child, into);
    }
  }
  return into;
}

export function FolderTool() {
  const { t, i18n } = useTranslation(['folder', 'common']);
  const toast = useToast();
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [gitignore, setGitignore] = useStored('folder.gitignore', true, isBoolean);
  const [skip, setSkip] = useStored('folder.skip', DEFAULT_SKIP, isNames);
  // Kept here so a new scan or another folder keeps the view; every visit starts on the table.
  const [view, setView] = useState<View>('table');
  const [scanning, setScanning] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const active = projects.find((project) => project.id === activeId) ?? projects[0] ?? null;

  const scan = useCallback(
    async (project: Project) => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      setScanning(0);
      setError('');
      try {
        const result = await scanFolder(project.source, {
          skip,
          gitignore,
          limit: FILE_LIMIT,
          signal: controller.signal,
          onProgress: (files) => setScanning(files),
        });
        setProjects((list) => list.map((entry) => (entry.id === project.id ? { ...entry, result } : entry)));
      } catch (caught) {
        if (!controller.signal.aborted) {
          setError(t('failed', { reason: caught instanceof Error ? caught.message : String(caught) }));
        }
      } finally {
        if (abort.current === controller) setScanning(null);
      }
    },
    [gitignore, skip, t],
  );

  const addSources = (sources: SourceDir[]) => {
    if (!sources.length) {
      setError(t('notFolder'));
      return;
    }
    const added = sources.map((source) => ({ id: nextId++, source, result: null }));
    setProjects((list) => [...list, ...added]);
    setActiveId(added[0]?.id ?? null);
  };

  // Scan the active folder whenever it has no result (new, or rules changed).
  useEffect(() => {
    if (active && !active.result) void scan(active);
  }, [active, scan]);

  // Rules changed: every folder needs a fresh scan.
  const rulesKey = `${gitignore}|${skip.join('/')}`;
  const lastRules = useRef(rulesKey);
  useEffect(() => {
    if (lastRules.current === rulesKey) return;
    lastRules.current = rulesKey;
    setProjects((list) => list.map((entry) => ({ ...entry, result: null })));
  }, [rulesKey]);

  useEffect(() => () => abort.current?.abort(), []);

  const choose = async () => {
    const picked = await pickFolder();
    if (picked === 'fallback') input.current?.click();
    else if (picked) addSources([picked]);
  };

  const onDrop = async (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer) addSources(await fromDrop(event.dataTransfer.items));
  };

  const dropHandlers = {
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop: (event: DragEvent) => void onDrop(event),
  };

  const hiddenInput = (
    <input
      ref={input}
      type="file"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      webkitdirectory=""
      onChange={(event) => {
        const source = fromFileList(Array.from(event.target.files ?? []));
        event.target.value = '';
        addSources(source ? [source] : []);
      }}
    />
  );

  const rules = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Check label={t('followGitignore')} checked={gitignore} onChange={setGitignore} />
      <SkipChips skip={skip} onChange={setSkip} />
    </div>
  );

  if (!projects.length) {
    return (
      <ToolPage id="folder">
        <div className="flex flex-col gap-3">
          <div
            {...dropHandlers}
            className={cn(
              'flex min-h-44 flex-col items-center justify-center gap-2 rounded-[14px] border border-dashed px-6 py-8 text-center',
              dragging ? 'border-ac bg-acs' : 'border-bd2 bg-sf',
            )}
          >
            <Icon name="folder" size={24} className="text-tx2" />
            <p className="m-0 text-[15px]">
              <Trans
                t={t}
                i18nKey="dropFolder"
                components={{
                  b: <b className="font-semibold" />,
                  pick: (
                    <button
                      type="button"
                      onClick={() => void choose()}
                      className="cursor-pointer font-medium text-ac underline underline-offset-2"
                    />
                  ),
                }}
              />
            </p>
            <p className="m-0 text-[13.5px] text-mu">{t('dropHint')}</p>
            {hiddenInput}
          </div>
          <div className="flex justify-center">{rules}</div>
          {error && <Banner tone="bad">{error}</Banner>}
        </div>
      </ToolPage>
    );
  }

  const result = active?.result ?? null;
  const name = active?.source.name ?? '';
  const download = (kind: 'txt' | 'svg', sort: SortKey) => {
    if (!result) return;
    const file = `${safeFileName(name)}-tree.${kind}`;
    if (kind === 'txt') saveText(treeText(result.root, sort), file);
    else saveText(treeSvg(result.root, sort), file, 'image/svg+xml');
    toast(t('common:toast.downloaded', { name: file }));
  };

  return (
    <ToolPage id="folder">
      <div className="flex flex-col gap-4">
        <div
          {...dropHandlers}
          className={cn(
            'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] border border-dashed px-3 py-2.5',
            dragging ? 'border-ac bg-acs' : 'border-bd2 bg-sf',
          )}
        >
          <Icon name="folder" size={18} className="text-mu" />
          {projects.map((project) => {
            const on = project.id === active?.id;
            return (
              <span
                key={project.id}
                className={cn(
                  'inline-flex items-center rounded-full font-mono text-[13px]',
                  on ? 'bg-tx text-bg' : 'bg-sf2 text-tx2',
                )}
              >
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setActiveId(project.id)}
                  className="cursor-pointer py-1 pr-1 pl-3"
                >
                  {project.source.name}/
                </button>
                <button
                  type="button"
                  aria-label={t('removeFolder', { name: project.source.name })}
                  onClick={() => {
                    setProjects((list) => list.filter((entry) => entry.id !== project.id));
                    if (on) setActiveId(null);
                  }}
                  className="flex size-6 cursor-pointer items-center justify-center rounded-full opacity-70 hover:opacity-100"
                >
                  <Icon name="x" size={12} />
                </button>
              </span>
            );
          })}
          <span className="text-[14px] text-tx2 max-md:hidden">{t('dropAnother')}</span>
          <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-2">
            {rules}
            <Button variant="primary" onClick={() => void choose()}>
              {t('chooseFolder')}
            </Button>
          </div>
          {hiddenInput}
        </div>

        {error && (
          <Banner tone="bad" onDismiss={() => setError('')}>
            {error}
          </Banner>
        )}

        {scanning !== null && !result ? (
          <Card className="flex items-center gap-3 text-[14.5px]" aria-live="polite">
            <Spinner />
            {t('scanning', { count: scanning })}
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => abort.current?.abort()}>
              {t('common:actions.cancel')}
            </Button>
          </Card>
        ) : result ? (
          <>
            <Stats
              className="grid-cols-2 [&>div:last-child]:col-span-2 lg:[&>div:last-child]:col-span-1"
              items={[
                { label: t('stats.files'), value: new Intl.NumberFormat(i18n.language).format(result.files) },
                {
                  label: t('stats.folders'),
                  value: new Intl.NumberFormat(i18n.language).format(result.folders),
                },
                { label: t('stats.lines'), value: new Intl.NumberFormat(i18n.language).format(result.lines) },
                { label: t('stats.size'), value: formatSize(result.size, i18n.language) },
                {
                  label: t('stats.largest'),
                  value: result.largest ? (
                    <span className="block truncate" title={result.largest.path}>
                      {result.largest.name}
                    </span>
                  ) : (
                    '—'
                  ),
                  note: result.largest ? formatSize(result.largest.size, i18n.language) : undefined,
                },
              ]}
            />
            {result.truncated && <Banner tone="warn">{t('truncated', { limit: FILE_LIMIT })}</Banner>}
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
              <StructureCard
                key={active?.id}
                result={result}
                view={view}
                onView={setView}
                onDownload={download}
              />
              <TypesCard result={result} />
            </div>
          </>
        ) : null}
      </div>
    </ToolPage>
  );
}

function SkipChips({ skip, onChange }: { skip: string[]; onChange: (value: string[]) => void }) {
  const { t } = useTranslation('folder');
  const [draft, setDraft] = useState('');
  const add = () => {
    const value = draft.trim().replace(/\/+$/, '');
    if (value && !skip.includes(value)) onChange([...skip, value]);
    setDraft('');
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[13.5px] text-mu">{t('skip')}</span>
      {skip.map((name) => (
        <span
          key={name}
          className="inline-flex items-center gap-0.5 rounded-[7px] bg-sf2 py-0.5 pr-0.5 pl-2 font-mono text-[12.5px]"
        >
          {name}
          <button
            type="button"
            aria-label={t('stopSkipping', { name })}
            onClick={() => onChange(skip.filter((entry) => entry !== name))}
            className="flex size-5 cursor-pointer items-center justify-center rounded-[5px] text-mu hover:text-tx"
          >
            <Icon name="x" size={11} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            add();
          }
        }}
        onBlur={add}
        aria-label={t('addSkip')}
        placeholder={t('addSkipPlaceholder')}
        className="h-7 w-20 rounded-[7px] border border-bd bg-sf px-2 font-mono text-[12.5px] outline-none focus:border-ac"
      />
    </div>
  );
}

function StructureCard({
  result,
  view,
  onView,
  onDownload,
}: {
  result: ScanResult;
  view: View;
  onView: (view: View) => void;
  onDownload: (kind: 'txt' | 'svg', sort: SortKey) => void;
}) {
  const { t, i18n } = useTranslation('folder');
  const [open, setOpen] = useState(() => initialOpen(result.root));
  const [showAll, setShowAll] = useState(() => new Set<string>());
  const [sort, setSort] = useState<SortKey>('name');
  const number = useMemo(() => new Intl.NumberFormat(i18n.language), [i18n.language]);

  const toggle = (path: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const rows: ReactNode[] = [];
  const walk = (node: DirNode, depth: number) => {
    const children = sortChildren(node.children, sort);
    const limit = showAll.has(node.path) ? children.length : VISIBLE_CHILDREN;
    for (const child of children.slice(0, limit)) {
      rows.push(
        <Row
          key={child.path}
          node={child}
          depth={depth}
          parentSize={node.size}
          open={open.has(child.path)}
          onToggle={() => toggle(child.path)}
          number={number}
        />,
      );
      if (child.kind === 'dir' && open.has(child.path)) walk(child, depth + 1);
    }
    if (children.length > limit) {
      rows.push(
        <tr key={`${node.path}/…more`} className="border-bd border-t">
          <td colSpan={3} className="py-1.5" style={{ paddingLeft: 16 + depth * 20 + 22 }}>
            <button
              type="button"
              onClick={() => setShowAll((current) => new Set(current).add(node.path))}
              className="cursor-pointer text-[14px] text-tx2 italic hover:text-tx"
            >
              {t('more', { count: children.length - limit })}
            </button>
          </td>
        </tr>,
      );
    }
  };
  walk(result.root, 0);

  const header = (key: SortKey, label: string, className: string) => (
    <th
      className={cn('px-4 py-2 font-semibold', className)}
      aria-sort={sort === key ? (key === 'name' ? 'ascending' : 'descending') : undefined}
    >
      <button
        type="button"
        onClick={() => setSort(key)}
        aria-label={t('sortBy', { column: label })}
        className={cn('cursor-pointer hover:text-tx', sort === key && 'text-tx')}
      >
        {label}
        {sort === key && <Icon name="sort" size={12} className="ml-1 inline" />}
      </button>
    </th>
  );

  return (
    <Card className="overflow-hidden p-0 sm:p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <h2 className="m-0 font-head text-[16px] font-bold">{t('structure')}</h2>
          <Segmented
            size="sm"
            label={t('view')}
            value={view}
            onChange={onView}
            options={[
              { value: 'table', label: t('viewTable') },
              { value: 'tree', label: t('viewTree') },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {view === 'table' && (
            <>
              <Button variant="ghost" size="sm" onClick={() => setOpen(allDirs(result.root))}>
                {t('expandAll')}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setOpen(new Set())}>
                {t('collapseAll')}
              </Button>
            </>
          )}
          <CopyButton value={() => treeText(result.root, sort)} label={t('copyTree')} variant="secondary" />
          <Button variant="secondary" size="sm" icon="download" onClick={() => onDownload('txt', sort)}>
            .txt
          </Button>
          <Button variant="secondary" size="sm" icon="download" onClick={() => onDownload('svg', sort)}>
            .svg
          </Button>
        </div>
      </div>
      {!result.root.children.length ? (
        <EmptyResult className="m-4">{t('emptyFolder')}</EmptyResult>
      ) : view === 'tree' ? (
        <TextTree root={result.root} sort={sort} />
      ) : (
        <div className="max-h-[720px] overflow-auto">
          <table className="w-full border-collapse text-[14.5px] max-sm:table-fixed">
            <thead className="sticky top-0 z-[1] bg-sf">
              <tr className="border-bd border-t text-left text-[13px] text-mu">
                {header('name', t('name'), '')}
                {header('lines', t('lines'), 'w-24 text-right max-sm:w-[64px] max-sm:px-2')}
                {header('size', t('size'), 'w-[34%] max-sm:w-[84px] max-sm:pr-3 max-sm:pl-2')}
              </tr>
            </thead>
            <tbody>{rows}</tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/**
 * The branch characters stay in the text, so a selection copies like a terminal's, but the lines are
 * drawn: the site's monospace font has no box-drawing glyphs, and the fallback's break the columns.
 */
const GUIDE = 'relative inline-block h-full w-[4ch] align-top text-transparent';
const GUIDE_DOWN = 'before:absolute before:top-0 before:left-[0.5ch] before:w-px before:bg-mu';
const GUIDE_ACROSS = 'after:absolute after:top-1/2 after:left-[0.5ch] after:h-px after:w-[2.7ch] after:bg-mu';
const GUIDE_CLASS: Record<Guide, string> = {
  '    ': GUIDE,
  '│   ': cn(GUIDE, GUIDE_DOWN, 'before:h-full'),
  '├── ': cn(GUIDE, GUIDE_DOWN, 'before:h-full', GUIDE_ACROSS),
  '└── ': cn(GUIDE, GUIDE_DOWN, 'before:h-1/2', GUIDE_ACROSS),
};

/** The same text Copy tree gives, drawn as a terminal shows it. */
function TextTree({ root, sort }: { root: DirNode; sort: SortKey }) {
  const { t } = useTranslation('folder');
  const rows = useMemo(() => treeRows(root, sort), [root, sort]);
  return (
    <section
      aria-label={t('viewTree')}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard
      tabIndex={0}
      className="max-h-[720px] overflow-auto border-bd border-t -outline-offset-2"
    >
      <pre className="m-0 w-fit px-4 py-3 font-mono text-[14px]">
        {rows.map((row) => (
          <div key={`${row.path}${row.dir ? '/' : ''}`} className="h-[21px] leading-[21px]">
            {row.guides.map((guide, level) => (
              <span key={level} aria-hidden="true" className={GUIDE_CLASS[guide]}>
                {guide}
              </span>
            ))}
            <span className={cn(row.dir && 'font-semibold text-ac')}>{row.name}</span>
          </div>
        ))}
      </pre>
    </section>
  );
}

function Row({
  node,
  depth,
  parentSize,
  open,
  onToggle,
  number,
}: {
  node: TreeNode;
  depth: number;
  parentSize: number;
  open: boolean;
  onToggle: () => void;
  number: Intl.NumberFormat;
}) {
  const { t, i18n } = useTranslation('folder');
  const dir = node.kind === 'dir';
  const share = parentSize ? node.size / parentSize : 0;
  return (
    // A folder's whole row toggles it with a mouse; keyboard users use the buttons in the first cell.
    <tr
      className={cn('border-bd border-t', dir && 'cursor-pointer hover:bg-sf2')}
      onClick={dir ? onToggle : undefined}
    >
      <td className="py-1.5 pr-2" style={{ paddingLeft: 16 + depth * 20 }}>
        <div className="flex min-w-0 items-center gap-1.5">
          {dir ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onToggle();
              }}
              aria-expanded={open}
              aria-label={open ? t('collapse', { name: node.name }) : t('expand', { name: node.name })}
              className="flex size-5 shrink-0 cursor-pointer items-center justify-center text-mu hover:text-tx"
            >
              <Icon
                name="chevron"
                size={14}
                className={cn('transition-transform', open ? '' : '-rotate-90')}
              />
            </button>
          ) : (
            <span className="w-5 shrink-0" />
          )}
          <Icon
            name={dir ? 'folder' : 'file'}
            size={16}
            className={cn('shrink-0', dir ? 'text-ac' : 'text-mu')}
          />
          {dir ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onToggle();
              }}
              className="min-w-0 cursor-pointer truncate font-semibold"
            >
              {node.name}/
            </button>
          ) : (
            <span className="min-w-0 truncate">{node.name}</span>
          )}
        </div>
      </td>
      <td className="px-4 py-1.5 text-right font-mono text-[13.5px] tabular-nums max-sm:px-2">
        {node.lines === null ? <span className="text-mu">{t('binary')}</span> : number.format(node.lines)}
      </td>
      <td className="px-4 py-1.5 max-sm:pr-3 max-sm:pl-2">
        <div className="flex items-center gap-2">
          <span
            className="h-1.5 shrink-0 rounded-full bg-ac/80 max-sm:hidden"
            style={{ width: `max(6px, calc(${Math.min(1, share) * 100}% * 0.6))` }}
          />
          <span className="font-mono text-[12.5px] whitespace-nowrap text-tx2">
            {formatSize(node.size, i18n.language)}
          </span>
        </div>
      </td>
    </tr>
  );
}

function TypesCard({ result }: { result: ScanResult }) {
  const { t, i18n } = useTranslation('folder');
  const [metric, setMetric] = useStored<'size' | 'lines'>(
    'folder.metric',
    'size',
    (value): value is 'size' | 'lines' => value === 'size' || value === 'lines',
  );
  const value = (stat: { size: number; lines: number }) => (metric === 'size' ? stat.size : stat.lines);
  const sorted = [...result.types].filter((stat) => value(stat) > 0).sort((a, b) => value(b) - value(a));
  const top = sorted.filter((stat) => stat.type !== 'other').slice(0, 5);
  const rest = sorted.filter((stat) => !top.includes(stat));
  const other = { type: 'other' as TypeId, files: 0, size: 0, lines: 0 };
  for (const stat of rest) {
    other.files += stat.files;
    other.size += stat.size;
    other.lines += stat.lines;
  }
  const list = other.files ? [...top, other] : top;
  const total = list.reduce((sum, stat) => sum + value(stat), 0) || 1;
  const number = new Intl.NumberFormat(i18n.language);

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 font-head text-[16px] font-bold">{t('byType')}</h2>
        <Segmented
          size="sm"
          label={t('metric')}
          value={metric}
          onChange={setMetric}
          options={[
            { value: 'size', label: t('size') },
            { value: 'lines', label: t('lines') },
          ]}
        />
      </div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-sf2" aria-hidden="true">
        {list.map((stat) => (
          <span
            key={stat.type}
            style={{ width: `${(value(stat) / total) * 100}%`, background: TYPE_COLOURS[stat.type] }}
          />
        ))}
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {list.map((stat) => (
          <li
            key={stat.type}
            className="flex items-center gap-2.5 border-bd border-b py-2 text-[14.5px] last:border-b-0"
          >
            <span
              className="size-2.5 shrink-0 rounded-[3px]"
              style={{ background: TYPE_COLOURS[stat.type] }}
            />
            <span className="min-w-0 flex-1 truncate">{t(`types.${stat.type}`)}</span>
            <span className="font-mono text-[12.5px] text-mu">{t('filesCount', { count: stat.files })}</span>
            <span className="w-20 text-right font-mono text-[13px]">
              {metric === 'size' ? formatSize(stat.size, i18n.language) : number.format(stat.lines)}
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 text-[13px] text-mu">
        {result.skipped.folders || result.skipped.files ? (
          <Fragment>
            {t('skipped', {
              names: new Intl.ListFormat(i18n.language, { type: 'unit' }).format(
                result.skipped.names.length < result.skipped.folders + result.skipped.files
                  ? [...result.skipped.names, '…']
                  : result.skipped.names,
              ),
              count: result.skipped.folders + result.skipped.files,
            })}{' '}
          </Fragment>
        ) : null}
        {t('limit', { limit: FILE_LIMIT })}
      </p>
    </Card>
  );
}
