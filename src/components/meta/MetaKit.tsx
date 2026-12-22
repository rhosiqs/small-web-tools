/**
 * Shared building blocks for the metadata tools (images, documents, media):
 * file strip, toolbar, summary grid, privacy card, tag table and compare table.
 */
import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyResult } from '@/components/ui/Banner';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Check, Input } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Segmented } from '@/components/ui/Segmented';
import { cn } from '@/lib/cn';

export interface MetaRow {
  id: string;
  group: string;
  /** Tag name as stored, e.g. "BodySerialNumber" or "lastModifiedBy". */
  name: string;
  value: string;
  private: boolean;
  map?: { lat: number; lon: number };
}

export type MetaView = 'details' | 'compare';

export interface FileCardData {
  id: number;
  name: string;
  sub: string;
  pill: { tone: 'ok' | 'warn'; text: string };
  thumb: ReactNode;
}

/** Pill text for a file card: "GPS · 6 private", "Nothing private", "Couldn't read" or "Cleaned". */
export function usePrivatePill() {
  const { t } = useTranslation();
  return (rows: MetaRow[], cleaned: boolean, lead: string, unreadable = false): FileCardData['pill'] => {
    if (cleaned) return { tone: 'ok', text: t('meta.cleaned') };
    if (unreadable) return { tone: 'warn', text: t('meta.unreadable') };
    const count = rows.filter((row) => row.private).length;
    if (!count) return { tone: 'ok', text: t('meta.nothingPrivate') };
    const text = t('meta.privateCount', { count });
    return { tone: 'warn', text: lead ? `${lead} · ${text}` : text };
  };
}

/** How many columns the add cell spans at 2 to 5 columns, so it closes the last row of the grid. */
function closingSpans(count: number): CSSProperties {
  const spans: Record<string, number> = {};
  for (const columns of [2, 3, 4, 5]) spans[`--close-${columns}`] = columns - (count % columns);
  return spans as CSSProperties;
}

export function FileStrip({
  files,
  activeId,
  busy,
  onSelect,
  onRemove,
  add,
}: {
  files: FileCardData[];
  /** The drop target for more files, shown as the last cell of the grid. */
  add?: ReactNode;
  activeId: number | null;
  busy: boolean;
  onSelect: (id: number) => void;
  onRemove: (id: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <ul
      className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      style={closingSpans(files.length + (busy ? 1 : 0))}
    >
      {files.map((file) => {
        const active = file.id === activeId;
        return (
          <li
            key={file.id}
            className={cn(
              'group relative flex min-w-0 items-center gap-3 rounded-[14px] border bg-sf p-2.5',
              active ? 'border-ac shadow-[0_0_0_1px_var(--color-ac)]' : 'border-bd',
            )}
          >
            <button
              type="button"
              onClick={() => onSelect(file.id)}
              aria-pressed={active}
              className="absolute inset-0 cursor-pointer rounded-[14px]"
              aria-label={file.name}
            />
            <span className="pointer-events-none shrink-0">{file.thumb}</span>
            <div className="pointer-events-none min-w-0 flex-1">
              <p className="m-0 truncate pr-6 text-[14px] font-semibold">{file.name}</p>
              <p className="m-0 truncate text-[12.5px] text-mu">{file.sub}</p>
              <span
                className={cn(
                  'mt-0.5 inline-block max-w-full truncate rounded-full px-2 py-px align-top text-[12px] font-semibold whitespace-nowrap',
                  file.pill.tone === 'warn' ? 'bg-warn-bg text-warn' : 'bg-ok-bg text-ok',
                )}
              >
                {file.pill.text}
              </span>
            </div>
            <IconButton
              icon="x"
              size="sm"
              iconSize={14}
              label={t('meta.removeFile', { name: file.name })}
              onClick={() => onRemove(file.id)}
              className="absolute top-1.5 right-1.5 size-7 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
            />
          </li>
        );
      })}
      {busy && (
        <li className="flex min-h-[76px] items-center rounded-[14px] border border-dashed border-bd2 px-3 text-[13.5px] text-mu">
          {t('meta.reading')}
        </li>
      )}
      {add && (
        <li className="min-w-0 sm:col-[span_var(--close-2)] md:col-[span_var(--close-3)] lg:col-[span_var(--close-4)] xl:col-[span_var(--close-5)]">
          {add}
        </li>
      )}
    </ul>
  );
}

export function MetaToolbar({
  view,
  onView,
  onJson,
  onZip,
  onClear,
}: {
  view: MetaView;
  onView: (view: MetaView) => void;
  onJson: () => void;
  onZip: () => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Segmented
        label={t('meta.view')}
        value={view}
        onChange={onView}
        options={[
          { value: 'details', label: t('meta.views.details') },
          { value: 'compare', label: t('meta.views.compare') },
        ]}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <Button variant="secondary" onClick={onJson}>
          {t('meta.exportJson')}
        </Button>
        <Button variant="secondary" icon="download" onClick={onZip}>
          {t('meta.allZip')}
        </Button>
        <Button variant="ghost" onClick={onClear}>
          {t('meta.clearAll')}
        </Button>
      </div>
    </div>
  );
}

/** Preview on top, then a two-column grid of label/value cells. */
export function SummaryCard({ top, cells }: { top: ReactNode; cells: [string, string][] }) {
  return (
    <Card className="overflow-hidden p-0 sm:p-0">
      {top}
      <dl className="m-0 grid grid-cols-2">
        {cells.map(([label, value], index) => (
          <div
            key={label}
            className={cn(
              'min-w-0 border-bd border-t px-3 py-2',
              index % 2 === 1 && 'border-l',
              // An odd last cell spans the row, so the grid never ends ragged.
              index === cells.length - 1 && index % 2 === 0 && 'col-span-2',
            )}
          >
            <dt className="text-[12.5px] text-mu">{label}</dt>
            <dd className="m-0 truncate text-[14.5px] font-semibold" title={value}>
              {value || '—'}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function PrivacyCard({
  privateCount,
  unreadable = false,
  title,
  body,
  cleaned,
  viewOnly,
  extra,
  canRemoveAll,
  onClean,
  onUndo,
  onDownload,
}: {
  privateCount: number;
  /** The file's metadata could not be read, so nothing can be promised about it. */
  unreadable?: boolean;
  title: string;
  body: string;
  cleaned: { mode: 'private' | 'all'; removed: number } | null;
  /** Shown instead of the buttons when this format can't be cleaned here. */
  viewOnly?: { title: string; body: string } | null;
  /** A note shown under the text, e.g. names that remain in the document body. */
  extra?: ReactNode;
  canRemoveAll: boolean;
  onClean: (mode: 'private' | 'all') => void;
  onUndo: () => void;
  onDownload: () => void;
}) {
  const { t } = useTranslation();
  if (cleaned) {
    return (
      <Card className="flex flex-col gap-3">
        <div className="flex gap-2.5">
          <Icon name="check" size={20} className="mt-0.5 shrink-0 text-ok" />
          <div>
            <h2 className="m-0 font-head text-[16px] font-bold">
              {cleaned.mode === 'all' ? t('meta.removedAll') : t('meta.removedPrivate')}
            </h2>
            <p className="m-0 mt-0.5 text-[14px] text-tx2">
              {t('meta.removedBody', { count: cleaned.removed })}
            </p>
            {extra}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="accent" icon="download" onClick={onDownload}>
            {t('meta.downloadClean')}
          </Button>
          <Button variant="secondary" onClick={onUndo}>
            {t('actions.undo')}
          </Button>
        </div>
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex gap-2.5">
        <Icon
          name={privateCount || unreadable ? 'alert' : 'check'}
          size={20}
          className={cn('mt-0.5 shrink-0', privateCount || unreadable ? 'text-warn' : 'text-ok')}
        />
        <div>
          <h2 className="m-0 font-head text-[16px] font-bold">{title}</h2>
          <p className="m-0 mt-0.5 text-[14px] text-tx2">{body}</p>
          {extra}
        </div>
      </div>
      {viewOnly ? (
        <div className="rounded-[10px] bg-sf2 px-3 py-2.5 text-[13.5px]">
          <p className="m-0 font-semibold">{viewOnly.title}</p>
          <p className="m-0 mt-0.5 text-tx2">{viewOnly.body}</p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="accent"
            onClick={() => onClean('private')}
            disabled={!privateCount}
            whyDisabled={t('blocked.nothingPrivate')}
          >
            {t('meta.removePrivate')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => onClean('all')}
            disabled={!canRemoveAll}
            whyDisabled={t('blocked.nothingPrivate')}
          >
            {t('meta.removeAll')}
          </Button>
        </div>
      )}
    </Card>
  );
}

export function TagTable<G extends string>({
  rows,
  groups,
  tagName,
  removed,
  mapLabel,
  emptyText,
}: {
  rows: MetaRow[];
  /** Replaces "no metadata tags" when the file could not be read at all. */
  emptyText?: string;
  groups: readonly { value: G; label: string }[];
  tagName: (name: string) => string;
  removed?: Set<string>;
  mapLabel?: string;
}) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<'all' | G>('all');
  const [query, setQuery] = useState('');
  const counts = useMemo(() => {
    const map = new Map<string, number>([['all', rows.length]]);
    for (const { value } of groups) map.set(value, rows.filter((row) => row.group === value).length);
    return map;
  }, [rows, groups]);
  const needle = query.trim().toLowerCase();
  const visible = rows.filter(
    (row) =>
      (filter === 'all' || row.group === filter) &&
      (!needle ||
        row.name.toLowerCase().includes(needle) ||
        tagName(row.name).toLowerCase().includes(needle) ||
        row.value.toLowerCase().includes(needle)),
  );
  const tabs = [{ value: 'all' as const, label: t('meta.all') }, ...groups];

  return (
    <Card className="overflow-hidden p-0 sm:p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-bd border-b px-3 pt-2">
        <div role="tablist" aria-label={t('meta.categories')} className="-mb-px flex overflow-x-auto">
          {tabs.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              onClick={() => setFilter(value)}
              disabled={value !== 'all' && !counts.get(value)}
              className={cn(
                'cursor-pointer border-b-2 px-2.5 py-2.5 text-[14.5px] font-semibold whitespace-nowrap disabled:cursor-default disabled:opacity-40',
                filter === value ? 'border-ac text-tx' : 'border-transparent text-tx2 hover:text-tx',
              )}
            >
              {label} <span className="text-[12.5px] font-medium text-mu">{counts.get(value) ?? 0}</span>
            </button>
          ))}
        </div>
        <label className="relative mb-2 w-full sm:w-[220px]">
          <span className="sr-only">{t('meta.searchTags')}</span>
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mu"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('meta.searchTags')}
            className="h-9 pl-9 text-[14px]"
          />
        </label>
      </div>
      {!rows.length ? (
        <EmptyResult className="m-4">{emptyText ?? t('meta.noTags')}</EmptyResult>
      ) : !visible.length ? (
        <EmptyResult className="m-4">{t('meta.noMatch', { query })}</EmptyResult>
      ) : (
        <div className="max-h-[640px] overflow-auto">
          <table className="w-full border-collapse text-[14.5px]">
            <thead className="sticky top-0 z-[1] bg-sf">
              <tr className="text-left text-[13px] text-mu">
                <th className="w-[42%] border-bd border-b px-4 py-2 font-semibold">{t('meta.tag')}</th>
                <th className="border-bd border-b px-4 py-2 font-semibold">{t('meta.value')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const gone = removed?.has(row.id);
                return (
                  <tr
                    key={row.id}
                    className={cn(
                      'border-bd border-b last:border-b-0',
                      row.private && !gone && 'bg-warn-bg/70',
                    )}
                  >
                    <td className="px-4 py-2 align-top">
                      <span className={cn(gone && 'text-mu line-through')}>{tagName(row.name)}</span>
                      {row.private && !gone && (
                        <span className="ml-2 text-[12px] font-semibold text-warn">{t('meta.private')}</span>
                      )}
                      {gone && (
                        <span className="ml-2 text-[12px] font-semibold text-ok">{t('meta.removed')}</span>
                      )}
                    </td>
                    <td className="px-4 py-2 align-top font-mono text-[13.5px] break-words">
                      <span className={cn(gone && 'text-mu line-through')}>{row.value}</span>
                      {row.map && !gone && mapLabel && (
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${row.map.lat}&mlon=${row.map.lon}#map=16/${row.map.lat}/${row.map.lon}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-3 inline-flex items-center gap-1 font-sans text-[13px] whitespace-nowrap text-ac underline underline-offset-2"
                        >
                          {mapLabel}
                          <Icon name="external" size={12} />
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function CompareTable({
  files,
  tagName,
}: {
  files: { id: number; name: string; rows: MetaRow[] }[];
  tagName: (name: string) => string;
}) {
  const { t } = useTranslation();
  const [onlyDiff, setOnlyDiff] = useState(false);
  const names = useMemo(() => {
    const order: string[] = [];
    const seen = new Set<string>();
    for (const file of files) {
      for (const row of file.rows) {
        if (!seen.has(row.name)) {
          seen.add(row.name);
          order.push(row.name);
        }
      }
    }
    return order;
  }, [files]);
  if (files.length < 2) return <EmptyResult>{t('meta.compareNeed')}</EmptyResult>;
  const lines = names
    .map((name) => {
      const values = files.map((file) => file.rows.find((row) => row.name === name)?.value ?? '');
      return { name, values, differs: new Set(values).size > 1 };
    })
    .filter((line) => !onlyDiff || line.differs);

  return (
    <Card className="overflow-hidden p-0 sm:p-0">
      <div className="flex items-center justify-end border-bd border-b px-4 py-2.5">
        <Check label={t('meta.onlyDiff')} checked={onlyDiff} onChange={setOnlyDiff} />
      </div>
      <div className="max-h-[640px] overflow-auto">
        <table className="w-full border-collapse text-[14px]">
          <thead className="sticky top-0 z-[1] bg-sf">
            <tr className="text-left text-[13px] text-mu">
              <th className="sticky left-0 border-bd border-b bg-sf px-4 py-2 font-semibold">
                {t('meta.tag')}
              </th>
              {files.map((file) => (
                <th
                  key={file.id}
                  className="max-w-[260px] truncate border-bd border-b px-4 py-2 font-semibold"
                >
                  {file.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr
                key={line.name}
                className={cn('border-bd border-b last:border-b-0', line.differs && 'bg-acs/60')}
              >
                <td className="sticky left-0 bg-inherit px-4 py-2 align-top whitespace-nowrap">
                  {tagName(line.name)}
                  {line.differs && <span className="sr-only"> ({t('meta.differs')})</span>}
                </td>
                {line.values.map((entry, index) => (
                  <td
                    key={files[index]?.id}
                    className={cn(
                      'max-w-[260px] px-4 py-2 align-top font-mono text-[13px] break-words',
                      !entry && 'text-mu',
                    )}
                  >
                    {entry || '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** Keeps a list of dropped files with object URLs, selection and busy count. */
export function useFileList<T extends { id: number; url?: string }>() {
  const [items, setItems] = useState<T[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(0);
  // Object URLs keep their files in memory until revoked, so leaving the tool must free them too.
  const latest = useRef(items);
  latest.current = items;
  useEffect(
    () => () => {
      for (const item of latest.current) if (item.url) URL.revokeObjectURL(item.url);
    },
    [],
  );
  const remove = useCallback((id: number) => {
    setItems((list) => {
      const gone = list.find((item) => item.id === id);
      if (gone?.url) URL.revokeObjectURL(gone.url);
      const rest = list.filter((item) => item.id !== id);
      setSelected((current) => (current === id ? (rest[0]?.id ?? null) : current));
      return rest;
    });
  }, []);
  const clear = useCallback(() => {
    setItems((list) => {
      for (const item of list) if (item.url) URL.revokeObjectURL(item.url);
      return [];
    });
    setSelected(null);
  }, []);
  const add = useCallback((item: T) => {
    setItems((list) => [...list, item]);
    setSelected((current) => current ?? item.id);
  }, []);
  const update = useCallback(
    (id: number, change: (item: T) => T) =>
      setItems((list) => list.map((item) => (item.id === id ? change(item) : item))),
    [],
  );
  const current = items.find((item) => item.id === selected) ?? items[0] ?? null;
  return { items, current, setSelected, busy, setBusy, add, remove, clear, update };
}
