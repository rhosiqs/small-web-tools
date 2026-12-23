import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import {
  CompareTable,
  FileStrip,
  MetaToolbar,
  type MetaView,
  PrivacyCard,
  SummaryCard,
  TagTable,
  useFileList,
  usePrivatePill,
} from '@/components/meta/MetaKit';
import { Banner } from '@/components/ui/Banner';
import { DropZone } from '@/components/ui/DropZone';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { baseName, safeFileName, saveBlob, saveText } from '@/lib/download';
import { formatSize, prettyName } from '@/lib/format';
import { ZipLimitError } from '@/lib/zip';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { MIME, readDocument, stripDocument, UnsupportedDocument } from './read';
import { DOC_GROUPS, type DocInfo, type DocKind, type DocRow } from './types';

registerStrings('doc-meta', en, zh);

type Mode = 'private' | 'all';
type PrivateKind = keyof typeof en.privacy.kinds;

interface Item {
  id: number;
  file: File;
  bytes: Uint8Array;
  info: DocInfo;
  cleaned: { mode: Mode; bytes: Uint8Array; removed: Set<string> } | null;
}

const ACCEPT = '.docx,.xlsx,.pptx,.docm,.xlsm,.pptm,.odt,.ods,.odp,.odg,.pdf,.doc,.xls,.ppt';
const KIND_ORDER: PrivateKind[] = ['people', 'company', 'manager', 'path', 'printed', 'other'];
const TILE: Record<DocKind, string> = {
  docx: '#2B579A',
  xlsx: '#217346',
  pptx: '#C43E1C',
  pdf: '#B42318',
  odt: '#0E7490',
  ods: '#0E7490',
  odp: '#0E7490',
  odg: '#0E7490',
};
let nextId = 1;

function kindOf(row: DocRow): PrivateKind {
  if (row.name === 'Company') return 'company';
  if (row.name === 'Manager') return 'manager';
  if (row.name === 'lastPrinted') return 'printed';
  if (/Template|Path|HyperlinkBase/.test(row.name) || /[\\/]/.test(row.value)) return 'path';
  if (/creator|lastModifiedBy|printedBy/.test(row.name)) return 'people';
  return 'other';
}

function Tile({ kind, size = 'sm' }: { kind: DocKind; size?: 'sm' | 'lg' }) {
  return (
    <span
      className={
        size === 'sm'
          ? 'flex size-12 items-center justify-center rounded-[10px] font-head text-[12px] font-bold text-white'
          : 'flex size-14 items-center justify-center rounded-[12px] font-head text-[14px] font-bold text-white'
      }
      style={{ background: TILE[kind] }}
    >
      {kind.toUpperCase()}
    </span>
  );
}

/** A schematic page: dark title bar, grey lines and a block in the format's colour. */
function PagePreview({ kind }: { kind: DocKind }) {
  return (
    <div className="flex h-[200px] items-center justify-center bg-sf2">
      <div className="flex h-[170px] w-[132px] flex-col gap-2 rounded-[4px] bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,.18)]">
        <span className="h-2 w-3/4 rounded-sm bg-[#1C1B18]" />
        <span className="h-1 w-full rounded-sm bg-[#D6D3CC]" />
        <span className="h-1 w-full rounded-sm bg-[#D6D3CC]" />
        <span className="h-1 w-2/3 rounded-sm bg-[#D6D3CC]" />
        <span className="my-1 h-9 w-full rounded-sm" style={{ background: TILE[kind] }} />
        <span className="h-1 w-full rounded-sm bg-[#D6D3CC]" />
        <span className="h-1 w-1/2 rounded-sm bg-[#D6D3CC]" />
      </div>
    </div>
  );
}

export function DocMetaTool() {
  const { t, i18n } = useTranslation(['doc-meta', 'common']);
  const toast = useToast();
  const files = useFileList<Item & { url?: string }>();
  const pillFor = usePrivatePill();
  const [view, setView] = useState<MetaView>('details');
  const [errors, setErrors] = useState<string[]>([]);
  const { add, setBusy } = files;

  const tagName = useCallback(
    (name: string) => (name in en.tags ? t(`tags.${name}` as 'tags.title') : prettyName(name)),
    [t],
  );

  const addFiles = useCallback(
    async (list: File[]) => {
      setBusy((count) => count + list.length);
      for (const file of list) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const info = await readDocument(bytes, file.name);
          add({ id: nextId++, file, bytes, info, cleaned: null });
        } catch (error) {
          const key =
            error instanceof UnsupportedDocument
              ? error.reason
              : error instanceof ZipLimitError
                ? 'tooBig'
                : 'broken';
          setErrors((all) => [t(`errors.${key}`, { name: file.name }), ...all].slice(0, 3));
        } finally {
          setBusy((count) => count - 1);
        }
      }
    },
    [add, setBusy, t],
  );

  const clean = async (item: Item, mode: Mode) => {
    const bytes = await stripDocument(item.bytes, item.info.kind, mode);
    if (!bytes) return;
    const after = await readDocument(bytes, item.file.name);
    const kept = new Set(after.rows.map((row) => `${row.id}=${row.value}`));
    const removed = new Set(
      item.info.rows.filter((row) => !kept.has(`${row.id}=${row.value}`)).map((row) => row.id),
    );
    files.update(item.id, (entry) => ({ ...entry, cleaned: { mode, bytes, removed } }));
  };

  const cleanName = (item: Item) => {
    const dot = item.file.name.lastIndexOf('.');
    const ext = dot > 0 ? item.file.name.slice(dot + 1).toLowerCase() : item.info.kind;
    return `${safeFileName(baseName(item.file.name))}-clean.${ext}`;
  };

  const downloadClean = (item: Item) => {
    if (!item.cleaned) return;
    const name = cleanName(item);
    saveBlob(new Blob([item.cleaned.bytes as BlobPart], { type: MIME[item.info.kind] }), name);
    toast(t('common:toast.downloaded', { name }));
  };

  const exportJson = () => {
    const data = files.items.map((item) => ({
      file: item.file.name,
      size: item.file.size,
      format: item.info.kind,
      properties: Object.fromEntries(item.info.rows.map((row) => [row.name, row.value])),
      private: item.info.rows.filter((row) => row.private).map((row) => row.name),
      namesInComments: item.info.people,
    }));
    const first = files.items[0];
    const name =
      files.items.length === 1 && first
        ? `${safeFileName(baseName(first.file.name))}-metadata.json`
        : 'document-metadata.json';
    saveText(JSON.stringify(data, null, 2), name, 'application/json');
    toast(t('common:toast.downloaded', { name }));
  };

  const exportZip = async () => {
    const editable = files.items.filter((item) => !item.info.locked);
    if (!editable.length) {
      setErrors((all) => [t('zipNone'), ...all].slice(0, 3));
      return;
    }
    const { zipSync } = await import('fflate');
    const entries: Record<string, Uint8Array> = {};
    for (const item of editable) {
      const bytes = item.cleaned?.bytes ?? (await stripDocument(item.bytes, item.info.kind, 'private'));
      if (!bytes) continue;
      let name = cleanName(item);
      for (let n = 2; name in entries; n += 1) name = name.replace(/-clean(-\d+)?\./, `-clean-${n}.`);
      entries[name] = bytes;
    }
    saveBlob(
      new Blob([zipSync(entries, { level: 0 }) as BlobPart], { type: 'application/zip' }),
      'clean-documents.zip',
    );
    toast(t('common:toast.downloaded', { name: 'clean-documents.zip' }));
  };

  const errorList = errors.map((error) => (
    <Banner
      key={error}
      tone="bad"
      onDismiss={() => setErrors((all) => all.filter((entry) => entry !== error))}
    >
      {error}
    </Banner>
  ));

  if (!files.items.length) {
    return (
      <ToolPage id="doc-meta">
        <div className="flex flex-col gap-3">
          <DropZone onFiles={(list) => void addFiles(list)} accept={ACCEPT} types={t('dropHint')} />
          {files.busy > 0 && <p className="m-0 text-[14px] text-mu">{t('common:meta.reading')}</p>}
          {errorList}
        </div>
      </ToolPage>
    );
  }

  const current = files.current;
  const countLine = (info: DocInfo) =>
    info.pages
      ? t('counts.pages', { count: info.pages })
      : info.sheets
        ? t('counts.sheets', { count: info.sheets })
        : info.slides
          ? t('counts.slides', { count: info.slides })
          : '';

  return (
    <ToolPage id="doc-meta">
      <div className="flex flex-col gap-4">
        {errorList}
        <FileStrip
          files={files.items.map((item) => {
            const rows = item.info.rows.filter((row) => row.private);
            const lead = rows.some((row) => row.name === 'creator')
              ? t('lead.creator')
              : rows.some((row) => row.name === 'Company')
                ? t('lead.company')
                : rows.some((row) => kindOf(row) === 'path')
                  ? t('lead.path')
                  : '';
            return {
              id: item.id,
              name: item.file.name,
              sub: [countLine(item.info), formatSize(item.file.size, i18n.language)]
                .filter(Boolean)
                .join(' · '),
              pill: pillFor(item.info.rows, Boolean(item.cleaned), lead),
              thumb: <Tile kind={item.info.kind} />,
            };
          })}
          activeId={current?.id ?? null}
          busy={files.busy > 0}
          onSelect={(id) => {
            files.setSelected(id);
            setView('details');
          }}
          onRemove={files.remove}
          add={
            <DropZone
              tile
              onFiles={(list) => void addFiles(list)}
              accept={ACCEPT}
              types={t('dropHint')}
              line={t('dropMore')}
              pickLabel={t('addDocs')}
            />
          }
        />
        <MetaToolbar
          view={view}
          onView={setView}
          onJson={exportJson}
          onZip={() => void exportZip()}
          onClear={() => {
            files.clear();
            setErrors([]);
          }}
        />
        {view === 'compare' ? (
          <CompareTable
            files={files.items.map((item) => ({ id: item.id, name: item.file.name, rows: item.info.rows }))}
            tagName={tagName}
          />
        ) : current ? (
          <div className="grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
            <div className="flex flex-col gap-4">
              <Summary item={current} />
              <DocPrivacy
                item={current}
                onClean={(mode) => void clean(current, mode)}
                onUndo={() => files.update(current.id, (entry) => ({ ...entry, cleaned: null }))}
                onDownload={() => downloadClean(current)}
              />
            </div>
            <TagTable
              key={current.id}
              rows={current.info.rows}
              groups={DOC_GROUPS.map((value) => ({ value, label: t(`groups.${value}`) }))}
              tagName={tagName}
              removed={current.cleaned?.removed}
            />
          </div>
        ) : null}
      </div>
    </ToolPage>
  );
}

function Summary({ item }: { item: Item }) {
  const { t, i18n } = useTranslation('doc-meta');
  const value = (name: string) => item.info.rows.find((row) => row.name === name)?.value ?? '';
  const day = (stamp: string) => {
    const date = new Date(stamp.replace(' ', 'T'));
    return Number.isNaN(date.getTime())
      ? stamp
      : new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' }).format(
          date,
        );
  };
  const app = value('Application').replace(/^Microsoft (Office )?/, '');
  const version = value('AppVersion').replace(/^(\d+\.\d)0*$/, '$1');
  return (
    <SummaryCard
      top={<PagePreview kind={item.info.kind} />}
      cells={[
        [t('summary.author'), value('creator')],
        [t('summary.lastSaved'), value('lastModifiedBy')],
        [t('summary.created'), value('created') && day(value('created'))],
        [t('summary.modified'), value('modified') && day(value('modified'))],
        [t('summary.app'), [app, version].filter(Boolean).join(' ')],
        [t('summary.revisions'), value('revision')],
      ]}
    />
  );
}

function DocPrivacy({
  item,
  onClean,
  onUndo,
  onDownload,
}: {
  item: Item;
  onClean: (mode: Mode) => void;
  onUndo: () => void;
  onDownload: () => void;
}) {
  const { t, i18n } = useTranslation('doc-meta');
  const privateRows = item.info.rows.filter((row) => row.private);
  const kinds = KIND_ORDER.filter((kind) => privateRows.some((row) => kindOf(row) === kind)).slice(0, 3);
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' });
  const people = item.info.people;
  const locked = item.info.locked;
  return (
    <PrivacyCard
      privateCount={privateRows.length}
      title={privateRows.length ? t('privacy.found', { count: privateRows.length }) : t('privacy.none')}
      body={
        privateRows.length
          ? t('privacy.body', { list: list.format(kinds.map((kind) => t(`privacy.kinds.${kind}`))) })
          : t('privacy.noneBody')
      }
      extra={
        people.length > 0 && (
          <p className="m-0 mt-2 rounded-[10px] bg-warn-bg px-3 py-2 text-[13.5px] text-warn">
            {t('privacy.people', { count: people.length, names: list.format(people.slice(0, 5)) })}
          </p>
        )
      }
      cleaned={item.cleaned ? { mode: item.cleaned.mode, removed: item.cleaned.removed.size } : null}
      viewOnly={locked ? { title: t(`privacy.${locked}`), body: t(`privacy.${locked}Body`) } : null}
      canRemoveAll={item.info.rows.length > 0}
      onClean={onClean}
      onUndo={onUndo}
      onDownload={onDownload}
    />
  );
}
