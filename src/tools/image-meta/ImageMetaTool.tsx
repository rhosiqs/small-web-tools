import { useCallback, useEffect, useState } from 'react';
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
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { baseName, safeFileName, saveBlob, saveText } from '@/lib/download';
import { extensionOf, formatSize, prettyName } from '@/lib/format';
import { type Histogram, histogramOfBlob, histogramPath, histogramPeak } from './histogram';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { GROUPS, type ImageInfo, type Row, readImage } from './read';
import { type StripMode, stripMetadata } from './strip';

const CLEANABLE = /^(JPE?G|PNG|WEBP)$/;

registerStrings('image-meta', en, zh);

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

const ACCEPT = 'image/*,.heic,.heif,.avif,.tif,.tiff,.cr3,.cr2,.nef,.nrw,.arw,.dng,.raf,.orf,.rw2,.pef,.srw';
const EXTENSION: Record<string, string> = { jpeg: 'jpg', png: 'png', webp: 'webp' };
const MIME: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const KIND_ORDER: PrivateKind[] = ['gps', 'serial', 'person', 'place', 'date', 'text'];
let nextId = 1;

function kindOf(row: Row): PrivateKind {
  if (row.group === 'gps') return 'gps';
  if (/Serial|UniqueID/.test(row.name)) return 'serial';
  if (/Owner|Artist|Author|creator|Creator|By-line|Writer|Contact|Email|Phone/.test(row.name))
    return 'person';
  if (/City|Country|Province|State|ocation|Address/.test(row.name)) return 'place';
  if (/Date|Time/.test(row.name)) return 'date';
  return 'text';
}

/** Nothing could be read from a file that this tool cannot fully parse: promise nothing about it. */
const unreadable = (info: ImageInfo) => info.rows.length === 0 && !info.format;

/** Rows that cleaning removed: present before, absent after re-reading the clean copy. */
async function removedRows(before: Row[], clean: Uint8Array): Promise<Set<string>> {
  const after = await readImage(clean);
  const kept = new Set(after.rows.map((row) => row.id));
  return new Set(before.filter((row) => !kept.has(row.id)).map((row) => row.id));
}

function Picture({ url, className, iconSize = 18 }: { url: string; className: string; iconSize?: number }) {
  const { t } = useTranslation('image-meta');
  const [broken, setBroken] = useState<string | null>(null);
  if (broken === url) {
    return (
      <span
        className={cn(
          className,
          'flex flex-col items-center justify-center gap-2 bg-sf2 px-4 text-center text-[13.5px] text-mu',
        )}
      >
        <Icon name="image" size={iconSize} />
        {iconSize > 20 && t('noPreview')}
      </span>
    );
  }
  return (
    <img src={url} alt="" className={cn('bg-sf2 object-cover', className)} onError={() => setBroken(url)} />
  );
}

export function ImageMetaTool() {
  const { t, i18n } = useTranslation(['image-meta', 'common']);
  const toast = useToast();
  const files = useFileList<Item>();
  const pillFor = usePrivatePill();
  const [view, setView] = useState<MetaView>('details');
  const [errors, setErrors] = useState<string[]>([]);
  const { add, setBusy } = files;

  const tagName = useCallback(
    (name: string) => (name in en.tags ? t(`tags.${name}` as 'tags.Make') : prettyName(name)),
    [t],
  );

  const addFiles = useCallback(
    async (list: File[]) => {
      setBusy((count) => count + list.length);
      for (const file of list) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const info = await readImage(bytes);
          // RAW files show their embedded preview JPEG; browsers cannot decode the RAW itself.
          const picture = info.preview ? new Blob([info.preview as BlobPart], { type: 'image/jpeg' }) : file;
          add({ id: nextId++, file, bytes, url: URL.createObjectURL(picture), info, cleaned: null });
        } catch {
          setErrors((all) => [t('unreadable', { name: file.name }), ...all].slice(0, 3));
        } finally {
          setBusy((count) => count - 1);
        }
      }
    },
    [add, setBusy, t],
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const list = Array.from(event.clipboardData?.files ?? []).filter((file) =>
        file.type.startsWith('image/'),
      );
      if (list.length) {
        event.preventDefault();
        void addFiles(list);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFiles]);

  const clean = async (item: Item, mode: StripMode) => {
    const bytes = stripMetadata(item.bytes, mode);
    if (!bytes) return;
    const removed = await removedRows(item.info.rows, bytes);
    files.update(item.id, (entry) => ({ ...entry, cleaned: { mode, bytes, removed } }));
  };

  const cleanName = (item: Item) =>
    `${safeFileName(baseName(item.file.name))}-clean.${EXTENSION[item.info.format ?? ''] ?? 'bin'}`;

  const downloadClean = (item: Item) => {
    if (!item.cleaned || !item.info.format) return;
    const name = cleanName(item);
    saveBlob(new Blob([item.cleaned.bytes as BlobPart], { type: MIME[item.info.format] }), name);
    toast(t('common:toast.downloaded', { name }));
  };

  const exportJson = () => {
    const data = files.items.map((item) => ({
      file: item.file.name,
      size: item.file.size,
      width: item.info.width,
      height: item.info.height,
      tags: Object.fromEntries(item.info.rows.map((row) => [row.name, row.value])),
      private: item.info.rows.filter((row) => row.private).map((row) => row.name),
    }));
    const first = files.items[0];
    const name =
      files.items.length === 1 && first
        ? `${safeFileName(baseName(first.file.name))}-metadata.json`
        : 'image-metadata.json';
    saveText(JSON.stringify(data, null, 2), name, 'application/json');
    toast(t('common:toast.downloaded', { name }));
  };

  const exportZip = async () => {
    const editable = files.items.filter((item) => item.info.format);
    if (!editable.length) {
      setErrors((all) => [t('zipNone'), ...all].slice(0, 3));
      return;
    }
    const { zipSync } = await import('fflate');
    const entries: Record<string, Uint8Array> = {};
    for (const item of editable) {
      const bytes = item.cleaned?.bytes ?? stripMetadata(item.bytes, 'private');
      if (!bytes) continue;
      let name = cleanName(item);
      for (let n = 2; name in entries; n += 1) name = name.replace(/-clean(-\d+)?\./, `-clean-${n}.`);
      entries[name] = bytes;
    }
    saveBlob(
      new Blob([zipSync(entries, { level: 0 }) as BlobPart], { type: 'application/zip' }),
      'clean-images.zip',
    );
    toast(t('common:toast.downloaded', { name: 'clean-images.zip' }));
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
      <ToolPage id="image-meta">
        <div className="flex flex-col gap-3">
          <DropZone onFiles={(list) => void addFiles(list)} accept={ACCEPT} types={t('dropHint')} />
          {files.busy > 0 && <p className="m-0 text-[14px] text-mu">{t('common:meta.reading')}</p>}
          {errorList}
        </div>
      </ToolPage>
    );
  }

  const current = files.current;
  const dims = (info: ImageInfo) =>
    info.width && info.height ? t('dims', { width: info.width, height: info.height }) : '';

  return (
    <ToolPage id="image-meta">
      <div className="flex flex-col gap-4">
        {errorList}
        <FileStrip
          files={files.items.map((item) => {
            const rows = item.info.rows.filter((row) => row.private);
            const lead = rows.some((row) => row.group === 'gps')
              ? t('pill.gps')
              : rows.some((row) => /Serial/.test(row.name))
                ? t('pill.serial')
                : '';
            return {
              id: item.id,
              name: item.file.name,
              sub: [dims(item.info), formatSize(item.file.size, i18n.language)].filter(Boolean).join(' · '),
              pill: pillFor(item.info.rows, Boolean(item.cleaned), lead, unreadable(item.info)),
              thumb: <Picture url={item.url} className="size-12 rounded-[10px]" />,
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
              pickLabel={t('addImages')}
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
              <ImagePrivacy
                item={current}
                onClean={(mode) => void clean(current, mode)}
                onUndo={() => files.update(current.id, (entry) => ({ ...entry, cleaned: null }))}
                onDownload={() => downloadClean(current)}
              />
            </div>
            <TagTable
              key={current.id}
              rows={current.info.rows}
              groups={GROUPS.map((value) => ({ value, label: t(`groups.${value}`) }))}
              tagName={tagName}
              removed={current.cleaned?.removed}
              mapLabel={t('openMap')}
              emptyText={unreadable(current.info) ? t('privacy.unreadable') : undefined}
            />
          </div>
        ) : null}
      </div>
    </ToolPage>
  );
}

function Summary({ item }: { item: Item }) {
  const { t, i18n } = useTranslation('image-meta');
  const { summary, width, height } = item.info;
  const taken = summary.taken
    ? new Intl.DateTimeFormat(i18n.language, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(summary.taken)
    : '';
  return (
    <SummaryCard
      top={
        <>
          <Picture url={item.url} className="block h-[200px] w-full" iconSize={26} />
          <Tones item={item} />
        </>
      }
      cells={[
        [t('summary.camera'), summary.camera],
        [t('summary.lens'), summary.lens],
        [t('summary.taken'), taken],
        [t('summary.exposure'), summary.exposure],
        [t('summary.size'), width && height ? t('dims', { width, height }) : ''],
        [t('summary.colour'), summary.colour],
        ...(item.info.shutter
          ? ([
              [
                t(item.info.shutter.kind === 'images' ? 'summary.images' : 'summary.shutter'),
                new Intl.NumberFormat(i18n.language).format(item.info.shutter.value),
              ],
            ] as [string, string][])
          : []),
      ]}
    />
  );
}

const W = 256;
const H = 56;

/** Brightness and RGB histogram under the preview, with how much of the picture is clipped. */
function Tones({ item }: { item: Item }) {
  const { t, i18n } = useTranslation('image-meta');
  const [histogram, setHistogram] = useState<Histogram | null>(null);
  // Cleaning replaces the item but not the picture, so depend on the picture alone.
  const { file } = item;
  const { preview } = item.info;
  useEffect(() => {
    let live = true;
    setHistogram(null);
    const source = preview ? new Blob([preview as BlobPart], { type: 'image/jpeg' }) : file;
    void histogramOfBlob(source).then((result) => {
      if (live) setHistogram(result);
    });
    return () => {
      live = false;
    };
  }, [file, preview]);
  if (!histogram?.pixels) return null;
  const peak = histogramPeak(histogram.red, histogram.green, histogram.blue, histogram.luma);
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 1 });
  const clipped = (share: number) => (
    <b className={cn('font-semibold', share >= 0.01 ? 'text-warn' : 'text-tx2')}>{percent.format(share)}</b>
  );
  return (
    <div className="border-bd border-t px-3 pt-2.5 pb-2">
      <svg
        role="img"
        aria-label={t('histogram.label')}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block h-14 w-full"
      >
        <path d={histogramPath(histogram.luma, peak, W, H)} className="fill-mu/30" />
        {(
          [
            [histogram.red, '#E5484D'],
            [histogram.green, '#30A46C'],
            [histogram.blue, '#3E63DD'],
          ] as const
        ).map(([bins, colour]) => (
          <path
            key={colour}
            d={histogramPath(bins, peak, W, H, false)}
            fill="none"
            stroke={colour}
            strokeWidth={1.25}
            strokeOpacity={0.85}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <p className="m-0 mt-1.5 flex flex-wrap justify-between gap-x-3 text-[12.5px] text-mu">
        <span>
          {t('histogram.shadows')} {clipped(histogram.shadows)} · {t('histogram.highlights')}{' '}
          {clipped(histogram.highlights)}
        </span>
        {item.info.preview && <span>{t('histogram.fromPreview')}</span>}
      </p>
    </div>
  );
}

function ImagePrivacy({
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
  const { t, i18n } = useTranslation('image-meta');
  const privateRows = item.info.rows.filter((row) => row.private);
  const kinds = KIND_ORDER.filter((kind) => privateRows.some((row) => kindOf(row) === kind)).slice(0, 3);
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' });
  // A JPG, PNG or WebP name whose bytes could not be read is damaged, not an unsupported format.
  const extension = extensionOf(item.file.name);
  const damaged = !item.info.format && CLEANABLE.test(extension);
  return (
    <PrivacyCard
      privateCount={privateRows.length}
      unreadable={unreadable(item.info)}
      title={
        privateRows.length
          ? t('privacy.found', { count: privateRows.length })
          : unreadable(item.info)
            ? t('privacy.unreadable')
            : t('privacy.none')
      }
      body={
        privateRows.length
          ? t('privacy.body', { list: list.format(kinds.map((kind) => t(`privacy.kinds.${kind}`))) })
          : damaged
            ? t('privacy.damagedBody', { format: extension })
            : unreadable(item.info)
              ? t('privacy.unreadableBody')
              : t('privacy.noneBody')
      }
      cleaned={item.cleaned ? { mode: item.cleaned.mode, removed: item.cleaned.removed.size } : null}
      viewOnly={
        item.info.format || damaged
          ? null
          : {
              title: t('privacy.viewOnly', { format: extension || item.file.type }),
              body: t('privacy.viewOnlyBody'),
            }
      }
      canRemoveAll={item.info.rows.length > 0}
      onClean={onClean}
      onUndo={onUndo}
      onDownload={onDownload}
    />
  );
}
