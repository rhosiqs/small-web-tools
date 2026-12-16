import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Banner, EmptyResult } from '@/components/ui/Banner';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DropZone } from '@/components/ui/DropZone';
import { Check, Input } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { baseName, safeFileName, saveBlob, saveText } from '@/lib/download';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { GROUPS, type Group, type ImageInfo, prettyName, type Row, readImage } from './read';
import { type StripMode, stripMetadata } from './strip';

registerStrings('image-meta', en, zh);

type View = 'details' | 'compare';
type Filter = 'all' | Group;
type PrivateKind = keyof typeof en.privacy.kinds;

interface Cleaned {
  mode: StripMode;
  bytes: Uint8Array;
  removed: Set<string>;
}

interface Item {
  id: number;
  file: File;
  bytes: Uint8Array;
  url: string;
  info: ImageInfo;
  cleaned: Cleaned | null;
}

const EXTENSION: Record<string, string> = { jpeg: 'jpg', png: 'png', webp: 'webp' };
const MIME: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

const KIND_ORDER: PrivateKind[] = ['gps', 'serial', 'person', 'place', 'date', 'text'];

function kindOf(row: Row): PrivateKind {
  if (row.group === 'gps') return 'gps';
  if (/Serial|UniqueID/.test(row.name)) return 'serial';
  if (/Owner|Artist|Author|creator|Creator|By-line|Writer|Contact|Email|Phone/.test(row.name))
    return 'person';
  if (/Date|Time/.test(row.name)) return 'date';
  if (/City|Country|Province|State|ocation|Address/.test(row.name)) return 'place';
  return 'text';
}

function formatSize(bytes: number, language: string): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toUpperCase() : '';
}

function Thumb({ url, className }: { url: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <span className={cn('flex items-center justify-center bg-sf2 text-mu', className)}>
        <Icon name="image" size={18} />
      </span>
    );
  }
  return <img src={url} alt="" className={cn('object-cover', className)} onError={() => setBroken(true)} />;
}

export function ImageMetaTool() {
  const { t, i18n } = useTranslation(['image-meta', 'common']);
  const toast = useToast();
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [view, setView] = useState<View>('details');
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(0);
  const nextId = useRef(1);
  const urls = useRef(new Set<string>());

  const tagName = useCallback(
    (name: string) => (name in en.tags ? t(`tags.${name}` as 'tags.Make') : prettyName(name)),
    [t],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      setBusy((count) => count + files.length);
      for (const file of files) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const info = await readImage(bytes);
          const url = URL.createObjectURL(file);
          urls.current.add(url);
          const id = nextId.current++;
          setItems((list) => [...list, { id, file, bytes, url, info, cleaned: null }]);
          setSelected((current) => current ?? id);
        } catch {
          setErrors((list) => [t('unreadable', { name: file.name }), ...list].slice(0, 3));
        } finally {
          setBusy((count) => count - 1);
        }
      }
    },
    [t],
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) =>
        file.type.startsWith('image/'),
      );
      if (files.length) {
        event.preventDefault();
        void addFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFiles]);

  const removeItem = (id: number) => {
    setItems((list) => {
      const gone = list.find((item) => item.id === id);
      if (gone) {
        URL.revokeObjectURL(gone.url);
        urls.current.delete(gone.url);
      }
      const rest = list.filter((item) => item.id !== id);
      setSelected((current) => (current === id ? (rest[0]?.id ?? null) : current));
      return rest;
    });
  };

  const clearAll = () => {
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current.clear();
    setItems([]);
    setSelected(null);
    setErrors([]);
  };

  const clean = async (id: number, mode: StripMode) => {
    const item = items.find((entry) => entry.id === id);
    if (!item) return;
    const bytes = stripMetadata(item.bytes, mode);
    if (!bytes) return;
    const after = await readImage(bytes);
    const kept = new Set(after.rows.map((row) => row.id));
    const removed = new Set(item.info.rows.filter((row) => !kept.has(row.id)).map((row) => row.id));
    setItems((list) =>
      list.map((entry) => (entry.id === id ? { ...entry, cleaned: { mode, bytes, removed } } : entry)),
    );
  };

  const undo = (id: number) =>
    setItems((list) => list.map((entry) => (entry.id === id ? { ...entry, cleaned: null } : entry)));

  const cleanName = (item: Item) =>
    `${safeFileName(baseName(item.file.name))}-clean.${EXTENSION[item.info.format ?? ''] ?? 'bin'}`;

  const downloadClean = (item: Item) => {
    if (!item.cleaned || !item.info.format) return;
    const name = cleanName(item);
    saveBlob(new Blob([item.cleaned.bytes as BlobPart], { type: MIME[item.info.format] }), name);
    toast(t('common:toast.downloaded', { name }));
  };

  const exportJson = () => {
    const data = items.map((item) => ({
      file: item.file.name,
      size: item.file.size,
      width: item.info.width,
      height: item.info.height,
      tags: Object.fromEntries(item.info.rows.map((row) => [row.name, row.value])),
      private: item.info.rows.filter((row) => row.private).map((row) => row.name),
    }));
    const name =
      items.length === 1 && items[0]
        ? `${safeFileName(baseName(items[0].file.name))}-metadata.json`
        : 'image-metadata.json';
    saveText(JSON.stringify(data, null, 2), name, 'application/json');
    toast(t('common:toast.downloaded', { name }));
  };

  const exportZip = async () => {
    const editable = items.filter((item) => item.info.format);
    if (!editable.length) {
      setErrors((list) => [t('zipNone'), ...list].slice(0, 3));
      return;
    }
    const { zipSync } = await import('fflate');
    const entries: Record<string, Uint8Array> = {};
    for (const item of editable) {
      const bytes = item.cleaned?.bytes ?? stripMetadata(item.bytes, 'private');
      if (!bytes) continue;
      let name = cleanName(item);
      for (let n = 2; name in entries; n += 1) name = name.replace(/(-clean)(-\d+)?\./, `$1-${n}.`);
      entries[name] = bytes;
    }
    const zip = zipSync(entries, { level: 0 });
    saveBlob(new Blob([zip as BlobPart], { type: 'application/zip' }), 'clean-images.zip');
    toast(t('common:toast.downloaded', { name: 'clean-images.zip' }));
  };

  const current = items.find((item) => item.id === selected) ?? items[0] ?? null;

  if (!items.length) {
    return (
      <ToolPage id="image-meta">
        <div className="flex flex-col gap-3">
          <DropZone
            onFiles={(files) => void addFiles(files)}
            accept="image/*,.heic,.heif,.avif,.tif,.tiff"
            types={t('dropHint')}
          />
          {busy > 0 && <p className="m-0 text-[14px] text-mu">{t('reading')}</p>}
          {errors.map((error) => (
            <Banner key={error} tone="bad">
              {error}
            </Banner>
          ))}
        </div>
      </ToolPage>
    );
  }

  return (
    <ToolPage id="image-meta">
      <div className="flex flex-col gap-4">
        <DropZone
          compact
          onFiles={(files) => void addFiles(files)}
          accept="image/*,.heic,.heif,.avif,.tif,.tiff"
          types={t('dropHint')}
          line={t('dropMore')}
          pickLabel={t('addImages')}
        />
        {errors.map((error) => (
          <Banner
            key={error}
            tone="bad"
            onDismiss={() => setErrors((list) => list.filter((entry) => entry !== error))}
          >
            {error}
          </Banner>
        ))}

        <ul className="m-0 flex list-none gap-2.5 overflow-x-auto p-0 pb-1">
          {items.map((item) => (
            <FileCard
              key={item.id}
              item={item}
              active={item.id === current?.id}
              onSelect={() => {
                setSelected(item.id);
                setView('details');
              }}
              onRemove={() => removeItem(item.id)}
            />
          ))}
          {busy > 0 && (
            <li className="flex w-[236px] shrink-0 items-center rounded-[14px] border border-dashed border-bd2 px-3 text-[13.5px] text-mu">
              {t('reading')}
            </li>
          )}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmented
            label={t('view')}
            value={view}
            onChange={setView}
            options={[
              { value: 'details', label: t('views.details') },
              { value: 'compare', label: t('views.compare') },
            ]}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="secondary" onClick={exportJson}>
              {t('exportJson')}
            </Button>
            <Button variant="secondary" icon="download" onClick={() => void exportZip()}>
              {t('allZip')}
            </Button>
            <Button variant="ghost" onClick={clearAll}>
              {t('clearAll')}
            </Button>
          </div>
        </div>

        {view === 'compare' ? (
          <CompareTable items={items} tagName={tagName} onlyDiff={onlyDiff} setOnlyDiff={setOnlyDiff} />
        ) : current ? (
          <div className="grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
            <div className="flex flex-col gap-4">
              <SummaryCard item={current} language={i18n.language} />
              <PrivacyCard
                item={current}
                onClean={(mode) => void clean(current.id, mode)}
                onUndo={() => undo(current.id)}
                onDownload={() => downloadClean(current)}
              />
            </div>
            <TagTable
              item={current}
              tagName={tagName}
              filter={filter}
              setFilter={setFilter}
              query={query}
              setQuery={setQuery}
            />
          </div>
        ) : null}
      </div>
    </ToolPage>
  );
}

function privatePill(item: Item, t: (key: string, options?: Record<string, unknown>) => string) {
  if (item.cleaned) return { tone: 'ok', text: t('pill.cleaned') } as const;
  const rows = item.info.rows.filter((row) => row.private);
  if (!rows.length) return { tone: 'ok', text: t('pill.nothing') } as const;
  const lead = rows.some((row) => row.group === 'gps')
    ? t('pill.gps')
    : rows.some((row) => /Serial/.test(row.name))
      ? t('pill.serial')
      : '';
  const count = t('pill.private', { count: rows.length });
  return { tone: 'warn', text: lead ? `${lead} · ${count}` : count } as const;
}

function FileCard({
  item,
  active,
  onSelect,
  onRemove,
}: {
  item: Item;
  active: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const { t, i18n } = useTranslation('image-meta');
  const pill = privatePill(item, t as never);
  const { width, height } = item.info;
  return (
    <li
      className={cn(
        'group relative flex w-[236px] shrink-0 items-center gap-3 rounded-[14px] border bg-sf p-2.5',
        active ? 'border-ac shadow-[0_0_0_1px_var(--color-ac)]' : 'border-bd',
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={active}
        className="absolute inset-0 cursor-pointer rounded-[14px]"
        aria-label={item.file.name}
      />
      <Thumb url={item.url} className="pointer-events-none size-12 shrink-0 rounded-[10px]" />
      <div className="pointer-events-none min-w-0 flex-1">
        <p className="m-0 truncate text-[14px] font-semibold">{item.file.name}</p>
        <p className="m-0 truncate text-[12.5px] text-mu">
          {width && height ? `${t('dims', { width, height })} · ` : ''}
          {formatSize(item.file.size, i18n.language)}
        </p>
        <span
          className={cn(
            'mt-0.5 inline-block rounded-full px-2 py-px text-[12px] font-semibold',
            pill.tone === 'warn' ? 'bg-warn-bg text-warn' : 'bg-ok-bg text-ok',
          )}
        >
          {pill.text}
        </span>
      </div>
      <IconButton
        icon="x"
        size="sm"
        iconSize={14}
        label={t('removeFile', { name: item.file.name })}
        onClick={onRemove}
        className="relative self-start sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      />
    </li>
  );
}

function SummaryCard({ item, language }: { item: Item; language: string }) {
  const { t } = useTranslation('image-meta');
  const { summary, width, height } = item.info;
  const cells: [string, string][] = [
    [t('summary.camera'), summary.camera],
    [t('summary.lens'), summary.lens],
    [
      t('summary.taken'),
      summary.taken
        ? new Intl.DateTimeFormat(language, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
          }).format(summary.taken)
        : '',
    ],
    [t('summary.exposure'), summary.exposure],
    [t('summary.size'), width && height ? t('dims', { width, height }) : ''],
    [t('summary.colour'), summary.colour],
  ];
  return (
    <Card className="overflow-hidden p-0 sm:p-0">
      <Preview url={item.url} />
      <dl className="m-0 grid grid-cols-2">
        {cells.map(([label, value], index) => (
          <div
            key={label}
            className={cn('min-w-0 border-bd border-t px-3 py-2', index % 2 === 1 && 'border-l')}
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

function Preview({ url }: { url: string }) {
  const { t } = useTranslation('image-meta');
  const [broken, setBroken] = useState<string | null>(null);
  if (broken === url) {
    return (
      <div className="flex h-[200px] flex-col items-center justify-center gap-2 bg-sf2 text-[13.5px] text-mu">
        <Icon name="image" size={26} />
        {t('noPreview')}
      </div>
    );
  }
  return (
    <img
      src={url}
      alt=""
      className="block h-[200px] w-full bg-sf2 object-cover"
      onError={() => setBroken(url)}
    />
  );
}

function PrivacyCard({
  item,
  onClean,
  onUndo,
  onDownload,
}: {
  item: Item;
  onClean: (mode: StripMode) => void;
  onUndo: () => void;
  onDownload: () => void;
}) {
  const { t, i18n } = useTranslation(['image-meta', 'common']);
  const privateRows = item.info.rows.filter((row) => row.private);
  const kinds = KIND_ORDER.filter((kind) => privateRows.some((row) => kindOf(row) === kind)).slice(0, 3);
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' });
  const format = item.info.format;

  if (item.cleaned) {
    return (
      <Card className="flex flex-col gap-3">
        <div className="flex gap-2.5">
          <Icon name="check" size={20} className="mt-0.5 shrink-0 text-ok" />
          <div>
            <h2 className="m-0 font-head text-[16px] font-bold">
              {item.cleaned.mode === 'all' ? t('privacy.removedAll') : t('privacy.removedPrivate')}
            </h2>
            <p className="m-0 mt-0.5 text-[14px] text-tx2">
              {t('privacy.removedBody', { count: item.cleaned.removed.size })}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="accent" icon="download" onClick={onDownload}>
            {t('privacy.downloadClean')}
          </Button>
          <Button variant="secondary" onClick={onUndo}>
            {t('common:actions.undo')}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex gap-2.5">
        <Icon
          name={privateRows.length ? 'alert' : 'check'}
          size={20}
          className={cn('mt-0.5 shrink-0', privateRows.length ? 'text-warn' : 'text-ok')}
        />
        <div>
          <h2 className="m-0 font-head text-[16px] font-bold">
            {privateRows.length ? t('privacy.found', { count: privateRows.length }) : t('privacy.none')}
          </h2>
          <p className="m-0 mt-0.5 text-[14px] text-tx2">
            {privateRows.length
              ? t('privacy.body', { list: list.format(kinds.map((kind) => t(`privacy.kinds.${kind}`))) })
              : t('privacy.noneBody')}
          </p>
        </div>
      </div>
      {format ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="accent" onClick={() => onClean('private')} disabled={!privateRows.length}>
            {t('privacy.removePrivate')}
          </Button>
          <Button variant="secondary" onClick={() => onClean('all')} disabled={!item.info.rows.length}>
            {t('privacy.removeAll')}
          </Button>
        </div>
      ) : (
        <div className="rounded-[10px] bg-sf2 px-3 py-2.5 text-[13.5px]">
          <p className="m-0 font-semibold">
            {t('privacy.viewOnly', { format: extensionOf(item.file.name) || item.file.type })}
          </p>
          <p className="m-0 mt-0.5 text-tx2">{t('privacy.viewOnlyBody')}</p>
        </div>
      )}
    </Card>
  );
}

function TagTable({
  item,
  tagName,
  filter,
  setFilter,
  query,
  setQuery,
}: {
  item: Item;
  tagName: (name: string) => string;
  filter: Filter;
  setFilter: (value: Filter) => void;
  query: string;
  setQuery: (value: string) => void;
}) {
  const { t } = useTranslation('image-meta');
  const rows = item.info.rows;
  const counts = useMemo(() => {
    const map = new Map<Filter, number>([['all', rows.length]]);
    for (const group of GROUPS) map.set(group, rows.filter((row) => row.group === group).length);
    return map;
  }, [rows]);
  const needle = query.trim().toLowerCase();
  const visible = rows.filter(
    (row) =>
      (filter === 'all' || row.group === filter) &&
      (!needle ||
        row.name.toLowerCase().includes(needle) ||
        tagName(row.name).toLowerCase().includes(needle) ||
        row.value.toLowerCase().includes(needle)),
  );
  const filters: Filter[] = ['all', ...GROUPS];

  return (
    <Card className="overflow-hidden p-0 sm:p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-bd border-b px-3 pt-2">
        <div role="tablist" aria-label={t('categories')} className="-mb-px flex overflow-x-auto">
          {filters.map((value) => (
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
              {t(`groups.${value}`)}{' '}
              <span className="text-[12.5px] font-medium text-mu">{counts.get(value) ?? 0}</span>
            </button>
          ))}
        </div>
        <label className="relative mb-2 w-full sm:w-[220px]">
          <span className="sr-only">{t('searchTags')}</span>
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mu"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('searchTags')}
            className="h-9 pl-9 text-[14px]"
          />
        </label>
      </div>
      {!rows.length ? (
        <EmptyResult className="m-4">{t('noTags')}</EmptyResult>
      ) : !visible.length ? (
        <EmptyResult className="m-4">{t('noMatch', { query })}</EmptyResult>
      ) : (
        <div className="max-h-[640px] overflow-auto">
          <table className="w-full border-collapse text-[14.5px]">
            <thead className="sticky top-0 z-[1] bg-sf">
              <tr className="text-left text-[13px] text-mu">
                <th className="w-[42%] border-bd border-b px-4 py-2 font-semibold">{t('tag')}</th>
                <th className="border-bd border-b px-4 py-2 font-semibold">{t('value')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const removed = item.cleaned?.removed.has(row.id);
                return (
                  <tr
                    key={row.id}
                    className={cn(
                      'border-bd border-b last:border-b-0',
                      row.private && !removed && 'bg-warn-bg/70',
                    )}
                  >
                    <td className="px-4 py-2 align-top">
                      <span className={cn(removed && 'text-mu line-through')}>{tagName(row.name)}</span>
                      {row.private && !removed && (
                        <span className="ml-2 text-[12px] font-semibold text-warn">{t('private')}</span>
                      )}
                      {removed && (
                        <span className="ml-2 text-[12px] font-semibold text-ok">{t('removed')}</span>
                      )}
                    </td>
                    <td className="px-4 py-2 align-top font-mono text-[13.5px] break-words">
                      <span className={cn(removed && 'text-mu line-through')}>{row.value}</span>
                      {row.map && !removed && (
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${row.map.lat}&mlon=${row.map.lon}#map=16/${row.map.lat}/${row.map.lon}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-3 inline-flex items-center gap-1 font-sans text-[13px] whitespace-nowrap text-ac underline underline-offset-2"
                        >
                          {t('openMap')}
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

function CompareTable({
  items,
  tagName,
  onlyDiff,
  setOnlyDiff,
}: {
  items: Item[];
  tagName: (name: string) => string;
  onlyDiff: boolean;
  setOnlyDiff: (value: boolean) => void;
}) {
  const { t } = useTranslation('image-meta');
  const names = useMemo(() => {
    const order: string[] = [];
    const seen = new Set<string>();
    for (const item of items) {
      for (const row of item.info.rows) {
        if (!seen.has(row.name)) {
          seen.add(row.name);
          order.push(row.name);
        }
      }
    }
    return order;
  }, [items]);
  if (items.length < 2) return <EmptyResult>{t('compare.need')}</EmptyResult>;
  const value = (item: Item, name: string) => item.info.rows.find((row) => row.name === name)?.value ?? '';
  const lines = names
    .map((name) => {
      const values = items.map((item) => value(item, name));
      return { name, values, differs: new Set(values).size > 1 };
    })
    .filter((line) => !onlyDiff || line.differs);

  return (
    <Card className="overflow-hidden p-0 sm:p-0">
      <div className="flex items-center justify-end border-bd border-b px-4 py-2.5">
        <Check label={t('compare.onlyDiff')} checked={onlyDiff} onChange={setOnlyDiff} />
      </div>
      <div className="max-h-[640px] overflow-auto">
        <table className="w-full border-collapse text-[14px]">
          <thead className="sticky top-0 z-[1] bg-sf">
            <tr className="text-left text-[13px] text-mu">
              <th className="sticky left-0 border-bd border-b bg-sf px-4 py-2 font-semibold">{t('tag')}</th>
              {items.map((item) => (
                <th
                  key={item.id}
                  className="max-w-[260px] truncate border-bd border-b px-4 py-2 font-semibold"
                >
                  {item.file.name}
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
                  {line.differs && <span className="sr-only"> ({t('compare.differs')})</span>}
                </td>
                {line.values.map((entry, index) => (
                  <td
                    key={items[index]?.id}
                    className={cn(
                      'max-w-[260px] px-4 py-2 align-top font-mono text-[13px] break-words',
                      !entry && 'text-mu',
                    )}
                  >
                    {entry || t('compare.missing')}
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
