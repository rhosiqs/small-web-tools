import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { useFileList } from '@/components/meta/MetaKit';
import { Banner, EmptyResult, Progress } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DropZone } from '@/components/ui/DropZone';
import { Icon } from '@/components/ui/Icon';
import { Tabs } from '@/components/ui/Tabs';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { baseName, safeFileName, saveBlob, saveText } from '@/lib/download';
import { formatSize, prettyName } from '@/lib/format';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { clock, inspectMedia, type MediaInfo } from './inspect';
import {
  type AudioChoice,
  extractAudio,
  type Job,
  removeTags,
  silentVideo,
  UnsupportedMedia,
  waveform,
} from './process';

registerStrings('media', en, zh);

type Tab = 'info' | 'tags' | 'split';

interface Item {
  id: number;
  file: File;
  url: string;
  info: MediaInfo;
  cleaned: { blob: Blob; extension: string } | null;
}

interface Running {
  kind: 'tags' | 'audio' | 'video';
  progress: number;
  job: Job | null;
}

const ACCEPT = 'audio/*,video/*,.mkv,.mov,.avi,.flac,.m4a,.opus,.ogg,.aac';
let nextId = 1;

export function MediaTool() {
  const { t, i18n } = useTranslation(['media', 'common']);
  const toast = useToast();
  const files = useFileList<Item>();
  const [tab, setTab] = useState<Tab>('info');
  const [errors, setErrors] = useState<string[]>([]);
  const [running, setRunning] = useState<Running | null>(null);
  const runningRef = useRef<Running | null>(null);
  runningRef.current = running;
  const { add, setBusy } = files;
  const number = useCallback(
    (value: number, digits = 0) =>
      new Intl.NumberFormat(i18n.language, { maximumFractionDigits: digits }).format(value),
    [i18n.language],
  );

  const addFiles = useCallback(
    async (list: File[]) => {
      setBusy((count) => count + list.length);
      for (const file of list) {
        try {
          const info = await inspectMedia(file);
          if (!info.video && !info.audio) throw new Error('no tracks');
          add({ id: nextId++, file, url: URL.createObjectURL(file), info, cleaned: null });
        } catch {
          setErrors((all) => [t('unreadable', { name: file.name }), ...all].slice(0, 3));
        } finally {
          setBusy((count) => count - 1);
        }
      }
    },
    [add, setBusy, t],
  );

  useEffect(() => () => runningRef.current?.job?.cancel(), []);

  const current = files.current;
  const effectiveTab: Tab = tab === 'split' && !current?.info.video ? 'info' : tab;

  const start = async (
    kind: Running['kind'],
    make: (onProgress: (value: number) => void) => Promise<Job>,
  ) => {
    if (!current || running) return;
    const item = current;
    const state: Running = { kind, progress: 0, job: null };
    setRunning(state);
    try {
      const job = await make((progress) => setRunning((now) => (now ? { ...now, progress } : now)));
      setRunning((now) => (now ? { ...now, job } : now));
      const result = await job.done;
      if (!result) return;
      if (kind === 'tags') {
        files.update(item.id, (entry) => ({ ...entry, cleaned: result }));
        return;
      }
      const suffix = kind === 'audio' ? 'audio' : 'video';
      const name = `${safeFileName(baseName(item.file.name))}-${suffix}.${result.extension}`;
      saveBlob(result.blob, name);
      toast(t('common:toast.downloaded', { name }));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const known = /^(audio|audio before video)/.exec(reason)?.[1];
      const message =
        error instanceof UnsupportedMedia && known
          ? t(known === 'audio' ? 'aviAudioCodec' : 'aviAudioOrder')
          : t('failed', { reason });
      setErrors((all) => [message, ...all].slice(0, 3));
    } finally {
      setRunning(null);
    }
  };

  const exportJson = () => {
    if (!current) return;
    const { info, file } = current;
    const data = {
      file: file.name,
      size: file.size,
      container: info.container,
      mimeType: info.mime,
      duration: info.duration,
      video: info.video,
      audio: info.audio,
      tags: Object.fromEntries(info.tags.map((row) => [row.name, row.value])),
    };
    const name = `${safeFileName(baseName(file.name))}-media.json`;
    saveText(JSON.stringify(data, null, 2), name, 'application/json');
    toast(t('common:toast.downloaded', { name }));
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
      <ToolPage id="media">
        <div className="flex flex-col gap-3">
          <DropZone onFiles={(list) => void addFiles(list)} accept={ACCEPT} types={t('emptyHint')} />
          {files.busy > 0 && <p className="m-0 text-[14px] text-mu">{t('common:meta.reading')}</p>}
          {errorList}
        </div>
      </ToolPage>
    );
  }

  return (
    <ToolPage id="media">
      <div className="flex flex-col gap-4">
        {errorList}
        <div className="grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <FileList
            items={files.items}
            activeId={current?.id ?? null}
            busy={files.busy > 0}
            onSelect={files.setSelected}
            onRemove={files.remove}
            onFiles={(list) => void addFiles(list)}
          />
          {current && (
            <Card className="overflow-hidden p-0 sm:p-0">
              <Header item={current} onJson={exportJson} number={number} />
              <Tabs
                value={effectiveTab}
                onChange={setTab}
                label={t('sections')}
                idPrefix="media"
                className="px-3"
                options={[
                  { value: 'info' as const, label: t('tabs.info') },
                  { value: 'tags' as const, label: t('tabs.tags') },
                  ...(current.info.video ? [{ value: 'split' as const, label: t('tabs.split') }] : []),
                ]}
              />
              <div id="media-panel" role="tabpanel" aria-labelledby={`media-tab-${effectiveTab}`}>
                {effectiveTab === 'info' && <Details item={current} number={number} />}
                {effectiveTab === 'tags' && (
                  <TagsPanel
                    item={current}
                    running={running?.kind === 'tags' ? running : null}
                    busy={Boolean(running)}
                    onRemove={() => void start('tags', (progress) => removeTags(current.file, progress))}
                    onUndo={() => files.update(current.id, (entry) => ({ ...entry, cleaned: null }))}
                    onDownload={() => {
                      if (!current.cleaned) return;
                      const name = `${safeFileName(baseName(current.file.name))}-clean.${current.cleaned.extension}`;
                      saveBlob(current.cleaned.blob, name);
                      toast(t('common:toast.downloaded', { name }));
                    }}
                  />
                )}
                {effectiveTab === 'split' && (
                  <SplitPanel
                    key={current.id}
                    item={current}
                    running={running?.kind === 'audio' || running?.kind === 'video' ? running : null}
                    busy={Boolean(running)}
                    onAudio={(choice) =>
                      void start('audio', (progress) => extractAudio(current.file, choice, progress))
                    }
                    onVideo={() => void start('video', (progress) => silentVideo(current.file, progress))}
                  />
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </ToolPage>
  );
}

function FileList({
  items,
  activeId,
  busy,
  onSelect,
  onRemove,
  onFiles,
}: {
  items: Item[];
  activeId: number | null;
  busy: boolean;
  onSelect: (id: number) => void;
  onRemove: (id: number) => void;
  onFiles: (files: File[]) => void;
}) {
  const { t, i18n } = useTranslation(['media', 'common']);
  const input = useRef<HTMLInputElement>(null);
  return (
    <Card className="overflow-hidden p-0 sm:p-0">
      <div className="flex items-center justify-between px-4 py-3">
        <h2 className="m-0 font-head text-[16px] font-bold">{t('files', { count: items.length })}</h2>
        <Button variant="primary" size="sm" icon="plus" onClick={() => input.current?.click()}>
          {t('add')}
        </Button>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            onFiles(Array.from(event.target.files ?? []));
            event.target.value = '';
          }}
        />
      </div>
      <ul className="m-0 list-none border-bd border-t p-0">
        {items.map((item) => {
          const on = item.id === activeId;
          return (
            <li
              key={item.id}
              className={cn(
                'group relative flex items-center gap-3 border-bd border-b px-4 py-2.5',
                on && 'bg-acs shadow-[inset_3px_0_0_var(--color-ac)]',
              )}
            >
              <button
                type="button"
                aria-pressed={on}
                aria-label={item.file.name}
                onClick={() => onSelect(item.id)}
                className="absolute inset-0 cursor-pointer"
              />
              <span className="pointer-events-none flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-sf2 text-tx2">
                <Icon name={item.info.video ? 'video' : 'music'} size={19} />
              </span>
              <span className="pointer-events-none min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-semibold">{item.file.name}</span>
                <span className="block text-[12.5px] text-mu">
                  {clock(item.info.duration, true)} · {formatSize(item.file.size, i18n.language)}
                </span>
              </span>
              <button
                type="button"
                aria-label={t('common:meta.removeFile', { name: item.file.name })}
                onClick={() => onRemove(item.id)}
                className="relative flex size-7 cursor-pointer items-center justify-center rounded-[8px] text-mu hover:bg-sf2 hover:text-tx sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
              >
                <Icon name="x" size={14} />
              </button>
            </li>
          );
        })}
        {busy && (
          <li className="border-bd border-b px-4 py-3 text-[13.5px] text-mu">{t('common:meta.reading')}</li>
        )}
      </ul>
      <DropZone onFiles={onFiles} accept={ACCEPT} types={t('emptyHint')} className="m-3 min-h-24 py-4" />
    </Card>
  );
}

type NumberFormat = (value: number, digits?: number) => string;

function Header({ item, onJson, number }: { item: Item; onJson: () => void; number: NumberFormat }) {
  const { t } = useTranslation('media');
  const { info } = item;
  const [playing, setPlaying] = useState(false);
  const chips = [
    info.video?.codec.split(' ')[0],
    info.video && `${info.video.width} × ${info.video.height}`,
    info.video?.fps && `${number(info.video.fps, 2)} fps`,
    info.audio &&
      `${info.audio.codec.split(' ')[0]} ${
        t(`channelNames.${info.audio.channels}` as 'channelNames.2', { defaultValue: '' }) ||
        `${info.audio.channels} ch`
      }`,
    item.file.size && info.duration ? `${number((item.file.size * 8) / info.duration / 1e6, 1)} Mb/s` : '',
  ].filter(Boolean) as string[];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-3 p-4 sm:grid-cols-[168px_minmax(0,1fr)_auto]">
      {info.video && info.playable === false ? (
        <AviPreview item={item} />
      ) : info.video ? (
        <div className="relative col-span-2 aspect-video w-full overflow-hidden rounded-[12px] bg-[#1A1916] sm:col-span-1 sm:h-[94px]">
          <video
            key={item.url}
            src={`${item.url}#t=0.1`}
            preload="metadata"
            controls={playing}
            muted={!playing}
            playsInline
            className="size-full object-cover"
          />
          {!playing && (
            <button
              type="button"
              onClick={(event) => {
                setPlaying(true);
                const video = event.currentTarget.parentElement?.querySelector('video');
                void video?.play().catch(() => undefined);
              }}
              aria-label={t('play', { name: item.file.name })}
              className="absolute inset-0 flex cursor-pointer items-center justify-center text-white"
            >
              <Icon name="play" size={26} />
              <span className="absolute right-1.5 bottom-1.5 rounded-[5px] bg-black/60 px-1.5 py-px font-mono text-[11.5px]">
                {clock(info.duration, true)}
              </span>
            </button>
          )}
        </div>
      ) : (
        <div className="col-span-2 flex h-[94px] w-full items-center justify-center rounded-[12px] bg-sf2 text-tx2 sm:col-span-1">
          <Icon name="music" size={30} />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <h2 className="m-0 truncate font-head text-[19px] font-bold">{item.file.name}</h2>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <span
              key={chip}
              className="rounded-[7px] bg-sf2 px-2 py-0.5 text-[12.5px] font-semibold text-tx2"
            >
              {chip}
            </span>
          ))}
        </div>
        {!info.video && (
          // biome-ignore lint/a11y/useMediaCaption: a preview of the person's own file; no captions exist
          <audio
            key={item.url}
            src={item.url}
            controls
            preload="metadata"
            className="mt-2 h-9 w-full max-w-md"
          />
        )}
      </div>
      <Button variant="secondary" onClick={onJson}>
        {t('exportJson')}
      </Button>
    </div>
  );
}

function Details({ item, number }: { item: Item; number: NumberFormat }) {
  const { t, i18n } = useTranslation('media');
  const { info } = item;
  const kbps = (bits: number | null) => (bits ? t('kbps', { value: number(bits / 1000) }) : '—');
  const video: [string, string][] | null = info.video && [
    [t('rows.codec'), info.video.codec],
    [t('rows.resolution'), `${info.video.width} × ${info.video.height} (${info.video.aspect})`],
    [t('rows.frameRate'), info.video.fps ? t('fps', { value: number(info.video.fps, 2) }) : '—'],
    [t('rows.bitrate'), kbps(info.video.bitrate)],
    [t('rows.colour'), [info.video.colour, info.video.hdr ? 'HDR' : ''].filter(Boolean).join(' · ') || '—'],
    [t('rows.duration'), clock(info.duration)],
  ];
  const channelName = info.audio
    ? t(`channelNames.${info.audio.channels}` as 'channelNames.2', { defaultValue: '' })
    : '';
  const audio: [string, string][] | null = info.audio && [
    [t('rows.codec'), info.audio.codec],
    [
      t('rows.channels'),
      channelName ? `${info.audio.channels} (${channelName})` : String(info.audio.channels),
    ],
    [t('rows.sampleRate'), t('hz', { value: number(info.audio.sampleRate) })],
    [t('rows.bitrate'), kbps(info.audio.bitrate)],
    [t('rows.language'), info.audio.language],
    ...(info.video ? [] : ([[t('rows.duration'), clock(info.duration)]] as [string, string][])),
  ];
  const file: [string, string][] = [
    [t('rows.container'), info.mime ? `${info.container} (${info.mime.split(';')[0]})` : info.container],
    [t('rows.size'), formatSize(item.file.size, i18n.language)],
  ];
  const groups: { title: string; rows: [string, string][] }[] = [
    ...(video ? [{ title: t('video'), rows: video }] : []),
    ...(audio ? [{ title: t('audio'), rows: [...audio, ...(video ? file.slice(0, 1) : [])] }] : []),
    ...(!video ? [{ title: t('file'), rows: file }] : []),
  ];
  return (
    <div className="grid border-bd md:grid-cols-2">
      {groups.map((group, index) => (
        <table
          key={group.title}
          className={cn(
            'w-full border-collapse text-[14.5px]',
            index % 2 === 1 && 'md:border-bd md:border-l',
          )}
        >
          <caption className="border-bd border-b px-4 py-2 text-left text-[13px] font-semibold text-mu">
            {group.title}
          </caption>
          <tbody>
            {group.rows.map(([label, value]) => (
              <tr key={label} className="border-bd border-b">
                <th scope="row" className="w-[42%] px-4 py-2 text-left font-normal">
                  {label}
                </th>
                <td className="px-4 py-2 font-mono text-[13.5px] break-words">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

function TagsPanel({
  item,
  running,
  busy,
  onRemove,
  onUndo,
  onDownload,
}: {
  item: Item;
  running: Running | null;
  busy: boolean;
  onRemove: () => void;
  onUndo: () => void;
  onDownload: () => void;
}) {
  const { t } = useTranslation(['media', 'common']);
  const rows = item.info.tags;
  const cleaned = Boolean(item.cleaned);
  const label = (name: string) =>
    name in en.tagNames ? t(`tagNames.${name}` as 'tagNames.title') : prettyName(name.replace(/^[©]/, ''));
  return (
    <div className="flex flex-col gap-3 p-4">
      {!rows.length ? (
        <EmptyResult>{t('noTags')}</EmptyResult>
      ) : (
        <div className="overflow-hidden rounded-[12px] border border-bd">
          <table className="w-full border-collapse text-[14.5px]">
            <thead>
              <tr className="bg-sf2 text-left text-[13px] text-mu">
                <th className="w-[38%] px-4 py-2 font-semibold">{t('tag')}</th>
                <th className="px-4 py-2 font-semibold">{t('value')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className={cn('border-bd border-t', row.private && !cleaned && 'bg-warn-bg/70')}
                >
                  <td className="px-4 py-2 align-top">
                    <span className={cn(cleaned && 'text-mu line-through')}>{label(row.name)}</span>
                    {cleaned ? (
                      <span className="ml-2 text-[12px] font-semibold text-ok">{t('removed')}</span>
                    ) : (
                      row.private && (
                        <span className="ml-2 text-[12px] font-semibold text-warn">{t('private')}</span>
                      )
                    )}
                  </td>
                  <td className="px-4 py-2 align-top font-mono text-[13.5px] break-words">
                    <span className={cn(cleaned && 'text-mu line-through')}>{row.value}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="m-0 text-[13.5px] text-tx2">
        {cleaned ? t('tagsRemoved', { count: rows.length }) : t('tagsNote')}
      </p>
      {running ? (
        <Progress label={t('removing')} value={running.progress} onCancel={() => running.job?.cancel()} />
      ) : cleaned ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="accent" icon="download" onClick={onDownload}>
            {t('download')}
          </Button>
          <Button variant="secondary" onClick={onUndo}>
            {t('common:actions.undo')}
          </Button>
        </div>
      ) : (
        <div>
          <Button
            variant="accent"
            onClick={onRemove}
            disabled={busy || !rows.length}
            whyDisabled={busy ? undefined : t('common:blocked.nothingPrivate')}
          >
            {t('removeAll')}
          </Button>
        </div>
      )}
    </div>
  );
}

function Waveform({ peaks }: { peaks: number[] | null }) {
  const { t } = useTranslation('media');
  const bars = peaks ?? Array.from({ length: 96 }, () => 0.06);
  return (
    <div
      role="img"
      aria-label={t('waveform')}
      className="flex h-16 items-center gap-[2px] rounded-[12px] bg-sf2 px-3"
    >
      {bars.map((peak, index) => (
        <span
          key={index}
          className={cn('flex-1 rounded-full', peaks ? 'bg-ac/80' : 'bg-bd2')}
          style={{ height: `${Math.max(6, peak * 100)}%` }}
        />
      ))}
    </div>
  );
}

function SplitPanel({
  item,
  running,
  busy,
  onAudio,
  onVideo,
}: {
  item: Item;
  running: Running | null;
  busy: boolean;
  onAudio: (choice: AudioChoice) => void;
  onVideo: () => void;
}) {
  const { t, i18n } = useTranslation('media');
  const { info } = item;
  const [choice, setChoice] = useState<AudioChoice>('original');
  const [peaks, setPeaks] = useState<number[] | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    if (info.audio) void waveform(item.file, info.duration).then((value) => live && setPeaks(value));
    return () => {
      live = false;
    };
  }, [item.file, info.audio, info.duration]);
  const canDecode = peaks !== null;
  const audioBits = info.audio?.bitrate ?? 128_000;
  const audioSize =
    choice === 'mp3'
      ? (192_000 * info.duration) / 8
      : choice === 'wav' && info.audio
        ? info.audio.sampleRate * info.audio.channels * 2 * info.duration
        : (audioBits * info.duration) / 8;
  const videoSize = Math.max(0, item.file.size - (audioBits * info.duration) / 8);
  const size = (bytes: number) => formatSize(bytes, i18n.language);
  const container = info.container.replace(/ \(MOV\)$/, '').replace('QuickTime', 'MOV');
  const choices: AudioChoice[] = ['original', 'mp3', 'wav'];

  return (
    <div className="flex flex-col gap-4 p-4">
      {info.audio && <Waveform peaks={peaks ?? null} />}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-[14px] border border-bd p-4">
          <h3 className="m-0 font-head text-[16px] font-bold">{t('audioOnly')}</h3>
          {info.audio ? (
            <>
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="sr-only">{t('audioOnly')}</legend>
                {choices.map((value) => (
                  <label
                    key={value}
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 text-[14.5px]',
                      value !== 'original' && !canDecode && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    <input
                      type="radio"
                      name="audio-choice"
                      value={value}
                      checked={choice === value}
                      disabled={value !== 'original' && !canDecode}
                      onChange={() => setChoice(value)}
                      className="size-4 accent-[var(--color-ac)]"
                    />
                    {value === 'original'
                      ? t('choices.original', { codec: info.audio?.codec.split(' ')[0] ?? '' })
                      : t(`choices.${value}`)}
                  </label>
                ))}
              </fieldset>
              {peaks === null && <p className="m-0 text-[13px] text-mu">{t('cantDecode')}</p>}
              <div className="mt-auto flex items-center gap-3">
                <Button variant="accent" icon="download" disabled={busy} onClick={() => onAudio(choice)}>
                  {t('save')}
                </Button>
                <span className="text-[13.5px] text-mu">
                  {t('estimate', { size: size(audioSize) })} ·{' '}
                  {choice === 'original' ? t('noReencode') : t('reencode')}
                </span>
              </div>
            </>
          ) : (
            <p className="m-0 text-[14px] text-mu">{t('noAudioTrack')}</p>
          )}
        </section>
        <section className="flex flex-col gap-3 rounded-[14px] border border-bd p-4">
          <h3 className="m-0 font-head text-[16px] font-bold">{t('videoOnly')}</h3>
          <p className="m-0 text-[14.5px]">{t('sameQuality', { container })}</p>
          <div className="mt-auto flex items-center gap-3">
            <Button variant="secondary" icon="download" disabled={busy || !info.audio} onClick={onVideo}>
              {t('save')}
            </Button>
            <span className="text-[13.5px] text-mu">
              {t('estimate', { size: size(videoSize) })} · {t('noReencode')}
            </span>
          </div>
        </section>
      </div>
      {running && (
        <Progress
          label={running.kind === 'audio' ? t('extracting') : t('muting')}
          value={running.progress}
          onCancel={() => running.job?.cancel()}
        />
      )}
    </div>
  );
}

/** Browsers can't play AVI: show the first frame when it is Motion JPEG, otherwise a video icon. */
function AviPreview({ item }: { item: Item }) {
  const { t } = useTranslation('media');
  const [poster, setPoster] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    let live = true;
    void import('./avi')
      .then(({ aviPoster }) => aviPoster(item.file))
      .then((blob) => {
        if (!blob || !live) return;
        url = URL.createObjectURL(blob);
        setPoster(url);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
      setPoster(null);
    };
  }, [item.file]);
  return (
    <div
      className="relative col-span-2 flex aspect-video w-full items-center justify-center overflow-hidden rounded-[12px] bg-[#1A1916] text-white/70 sm:col-span-1 sm:h-[94px]"
      title={t('noPlayback')}
    >
      {poster ? (
        <img src={poster} alt="" className="size-full object-cover" />
      ) : (
        <Icon name="video" size={26} />
      )}
      <span className="absolute right-1.5 bottom-1.5 rounded-[5px] bg-black/60 px-1.5 py-px font-mono text-[11.5px] text-white">
        {clock(item.info.duration, true)}
      </span>
    </div>
  );
}
