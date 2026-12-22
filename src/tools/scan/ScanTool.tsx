import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { DropZone } from '@/components/ui/DropZone';
import { Check, Select } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { saveText } from '@/lib/download';
import { useMode } from '@/lib/useMode';
import { useStored } from '@/lib/useStored';
import { type Classified, classify, formatName, groupProduct, toCsv } from './classify';
import { decodeFile, decodeImageData, type Found, preloadDecoder } from './decode';
import en from './i18n/en';
import zh from './i18n/zh-TW';

registerStrings('scan', en, zh);

const SCAN_MODES = ['camera', 'image'] as const;
const REPEAT_MS = 3000;
const FRAME_MS = 160;
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

interface Result extends Found, Classified {
  id: number;
  time: Date;
  source: string;
}

type CameraState = 'idle' | 'starting' | 'running' | 'paused' | CameraError;
type CameraError = 'denied' | 'missing' | 'busy' | 'insecure' | 'other';

function cameraError(error: unknown): CameraError {
  if (!window.isSecureContext || !navigator.mediaDevices) return 'insecure';
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'other';
}

function beep() {
  try {
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.value = 1320;
    gain.gain.setValueAtTime(0.12, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.12);
    tone.connect(gain).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.13);
    tone.onended = () => void audio.close();
  } catch {
    // Audio is a nicety; ignore browsers that refuse it.
  }
}

export function ScanTool() {
  const { t, i18n } = useTranslation(['scan', 'common']);
  const toast = useToast();
  const [mode, setMode] = useMode(SCAN_MODES, 'camera');
  const [keepScanning, setKeepScanning] = useStored('scan.keep', true, isBoolean);
  const [sound, setSound] = useStored('scan.beep', false, isBoolean);
  const [results, setResults] = useState<Result[]>([]);
  const [notes, setNotes] = useState<{ tone: 'info' | 'bad'; text: string }[]>([]);
  const [camera, setCamera] = useState<CameraState>('idle');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const [torch, setTorch] = useState<boolean | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const lastSeen = useRef(new Map<string, number>());
  const nextId = useRef(1);
  const options = useRef({ keepScanning, sound });
  options.current = { keepScanning, sound };

  const add = useCallback((found: Found[], source: string) => {
    const now = Date.now();
    const fresh = found.filter((item) => {
      const key = `${item.format}:${item.text}`;
      const seen = lastSeen.current.get(key);
      lastSeen.current.set(key, now);
      return source !== 'camera' || !seen || now - seen > REPEAT_MS;
    });
    if (!fresh.length) return false;
    setResults((list) => [
      ...fresh.map((item) => ({
        ...item,
        ...classify(item.text, item.format),
        id: nextId.current++,
        time: new Date(now),
        source,
      })),
      ...list,
    ]);
    if (options.current.sound) beep();
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(40);
    return true;
  }, []);

  const run = useRef(0);
  const stopCamera = useCallback(() => {
    run.current += 1;
    for (const track of stream.current?.getTracks() ?? []) track.stop();
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setTorch(null);
  }, []);

  const startCamera = useCallback(
    async (id = deviceId) => {
      stopCamera();
      const token = run.current;
      preloadDecoder();
      if (!navigator.mediaDevices?.getUserMedia) return setCamera('insecure');
      setCamera('starting');
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: id
            ? { deviceId: { exact: id } }
            : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        // A newer start or a stop happened while waiting (tab switch, React re-run): drop this stream.
        if (token !== run.current) {
          for (const track of media.getTracks()) track.stop();
          return;
        }
        stream.current = media;
        if (video.current) {
          video.current.srcObject = media;
          await video.current.play().catch(() => {});
        }
        if (token !== run.current) return;
        const track = media.getVideoTracks()[0];
        const capabilities = track?.getCapabilities?.() as
          | (MediaTrackCapabilities & { torch?: boolean })
          | undefined;
        setTorch(capabilities?.torch ? false : null);
        setDevices((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'));
        setCamera('running');
      } catch (error) {
        if (token !== run.current) return;
        stopCamera();
        setCamera(cameraError(error));
      }
    },
    [deviceId, stopCamera],
  );

  // Camera on while the Camera tab is open; off when leaving it or the page.
  // biome-ignore lint/correctness/useExhaustiveDependencies: restart only when the tab changes
  useEffect(() => {
    if (mode !== 'camera') return;
    void startCamera();
    return stopCamera;
  }, [mode]);

  // Read frames while running. One frame at a time; never queue work faster than it finishes.
  useEffect(() => {
    if (camera !== 'running') return;
    let live = true;
    let timer = 0;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const tick = async () => {
      const element = video.current;
      if (!live || !element || !context) return;
      if (element.readyState >= 2 && element.videoWidth) {
        const scale = Math.min(1, 1280 / Math.max(element.videoWidth, element.videoHeight));
        const width = Math.round(element.videoWidth * scale);
        const height = Math.round(element.videoHeight * scale);
        // Setting a canvas size, even to the same value, throws its buffer away.
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        context.drawImage(element, 0, 0, canvas.width, canvas.height);
        try {
          const found = await decodeImageData(context.getImageData(0, 0, canvas.width, canvas.height));
          if (live && found.length && add(found, 'camera') && !options.current.keepScanning) {
            setCamera('paused');
            return;
          }
        } catch {
          // A bad frame is not worth reporting; the next one usually reads.
        }
      }
      if (live) timer = window.setTimeout(tick, FRAME_MS);
    };
    void tick();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [camera, add]);

  const toggleTorch = async () => {
    const track = stream.current?.getVideoTracks()[0];
    if (!track || torch === null) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      setTorch(!torch);
    } catch {
      setTorch(null);
    }
  };

  const readFiles = useCallback(
    async (files: File[]) => {
      for (const file of files) {
        setNotes((list) =>
          [{ tone: 'info' as const, text: t('reading', { name: file.name }) }, ...list].slice(0, 4),
        );
        try {
          const found = await decodeFile(file);
          setNotes((list) => list.filter((note) => note.text !== t('reading', { name: file.name })));
          if (!found.length) {
            setNotes((list) =>
              [{ tone: 'bad' as const, text: t('noneFound', { name: file.name }) }, ...list].slice(0, 4),
            );
          } else {
            add(found, file.name);
          }
        } catch {
          setNotes((list) => [
            { tone: 'bad' as const, text: t('unreadable', { name: file.name }) },
            ...list.filter((note) => note.text !== t('reading', { name: file.name })),
          ]);
        }
      }
    },
    [add, t],
  );

  // Paste images anywhere on the page while the Image tab is open.
  useEffect(() => {
    if (mode !== 'image') return;
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) =>
        file.type.startsWith('image/'),
      );
      if (files.length) {
        event.preventDefault();
        void readFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [mode, readFiles]);

  const exportCsv = () => {
    const name = 'scans.csv';
    saveText(
      toCsv(
        [...results].reverse().map((r) => ({
          time: r.time,
          format: formatName(r.format),
          kind: r.kind,
          text: r.text,
          source: r.source,
        })),
      ),
      name,
      'text/csv;charset=utf-8',
    );
    toast(t('common:toast.downloaded', { name }));
  };

  const relative = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto' });
  const [, setNow] = useState(0);
  const hasResults = results.length > 0;
  useEffect(() => {
    if (!hasResults) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [hasResults]);
  const when = (time: Date) => {
    const minutes = Math.round((time.getTime() - Date.now()) / 60_000);
    return minutes === 0 ? relative.format(0, 'second') : relative.format(minutes, 'minute');
  };

  const cameraProblem = ['denied', 'missing', 'busy', 'insecure', 'other'].includes(camera)
    ? (camera as CameraError)
    : null;

  return (
    <ToolPage id="scan">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_440px]">
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented
              label={t('source')}
              value={mode}
              onChange={setMode}
              options={SCAN_MODES.map((value) => ({
                value,
                label: t(`modes.${value}`),
                icon: value === 'camera' ? 'camera' : 'image',
              }))}
            />
            {mode === 'camera' && (
              <div className="flex items-center gap-1.5">
                {devices.length > 1 && (
                  <Select
                    aria-label={t('camera')}
                    value={deviceId}
                    onChange={(event) => {
                      setDeviceId(event.target.value);
                      void startCamera(event.target.value);
                    }}
                    className="w-[200px] [&_select]:h-9 [&_select]:text-[14px]"
                  >
                    <option value="">{t('defaultCamera')}</option>
                    {devices.map((device, index) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label || `${t('camera')} ${index + 1}`}
                      </option>
                    ))}
                  </Select>
                )}
                {torch !== null && (
                  <IconButton
                    icon="bolt"
                    label={t('torch')}
                    aria-pressed={torch}
                    onClick={toggleTorch}
                    className={cn(torch && 'text-ac')}
                  />
                )}
              </div>
            )}
          </div>

          {mode === 'camera' ? (
            <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-[14px] bg-[#1A1916] text-white">
              <video
                ref={video}
                muted
                playsInline
                className={cn(
                  'absolute inset-0 size-full object-cover',
                  camera === 'running' || camera === 'paused' ? '' : 'invisible',
                )}
              />
              {(camera === 'running' || camera === 'paused') && (
                <>
                  <div className="pointer-events-none absolute top-1/2 left-1/2 size-[min(240px,70%)] -translate-1/2 rounded-[18px] shadow-[0_0_0_2000px_rgba(0,0,0,.38)]" />
                  <svg
                    viewBox="0 0 240 240"
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-1/2 size-[min(240px,70%)] -translate-1/2"
                  >
                    <path
                      d="M4 44V20A16 16 0 0 1 20 4h24M196 4h24a16 16 0 0 1 16 16v24M236 196v24a16 16 0 0 1-16 16h-24M44 236H20A16 16 0 0 1 4 220v-24"
                      fill="none"
                      stroke="#FF8A4C"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </>
              )}
              {cameraProblem ? (
                <div className="relative flex max-w-sm flex-col items-center gap-3 px-6 text-center">
                  <Icon name="camera" size={28} className="opacity-70" />
                  <p role="alert" className="m-0 text-[15px] leading-snug">
                    {t(`cameraErrors.${cameraProblem}`)}
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => void startCamera()}>
                      {t('start')}
                    </Button>
                    <Button size="sm" variant="ghost" className="text-white" onClick={() => setMode('image')}>
                      {t('modes.image')}
                    </Button>
                  </div>
                </div>
              ) : camera === 'starting' || camera === 'idle' ? (
                <p className="relative m-0 text-[14px] opacity-80">{t('starting')}</p>
              ) : null}
              {(camera === 'running' || camera === 'paused') && (
                <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[12.5px] font-medium">
                  <span
                    className={cn(
                      'size-[7px] rounded-full',
                      camera === 'running' ? 'bg-[#4ADE80]' : 'bg-[#FBBF24]',
                    )}
                  />
                  {camera === 'running' ? t('scanning') : t('paused')}
                </span>
              )}
              {camera === 'paused' && (
                <Button
                  variant="primary"
                  className="absolute right-3 bottom-3"
                  size="sm"
                  icon="refresh"
                  iconSize={15}
                  onClick={() => setCamera('running')}
                >
                  {t('resume')}
                </Button>
              )}
            </div>
          ) : (
            <DropZone
              onFiles={(files) => void readFiles(files)}
              accept="image/*"
              types={t('dropHint')}
              className="aspect-video"
            />
          )}

          {notes.length > 0 && mode === 'image' && (
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13.5px]">
              {notes.map((note) => (
                <li key={note.text} className={note.tone === 'bad' ? 'text-bad' : 'text-mu'}>
                  {note.text}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex flex-wrap gap-x-[18px] gap-y-2">
              {mode === 'camera' && (
                <Check label={t('keepScanning')} checked={keepScanning} onChange={setKeepScanning} />
              )}
              <Check label={t('beep')} checked={sound} onChange={setSound} />
            </div>
            {mode === 'camera' && <span className="text-[13px] text-mu">{t('neverLeaves')}</span>}
          </div>
        </Card>

        <Card className="overflow-hidden p-0 sm:p-0" aria-live="polite">
          <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2.5">
            <h2 className="m-0 font-head text-[16px] font-bold">{t('results', { count: results.length })}</h2>
            <div className="flex gap-0.5">
              <Button
                variant="ghost"
                size="sm"
                className="text-[13px]"
                onClick={exportCsv}
                disabled={!results.length}
                whyDisabled={t('common:blocked.scanFirst')}
              >
                {t('exportCsv')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-[13px]"
                onClick={() => {
                  setResults([]);
                  lastSeen.current.clear();
                }}
                disabled={!results.length}
              >
                {t('clear')}
              </Button>
            </div>
          </div>
          {results.length === 0 ? (
            <p className="m-0 border-t border-bd px-4 py-8 text-center text-[14px] text-mu">
              {t('emptyResults')}
            </p>
          ) : (
            <ol className="m-0 max-h-[70vh] list-none overflow-y-auto p-0">
              {results.map((result, index) => (
                <ResultRow key={result.id} result={result} latest={index === 0} when={when(result.time)} />
              ))}
            </ol>
          )}
        </Card>
      </div>
    </ToolPage>
  );
}

function ResultRow({ result, latest, when }: { result: Result; latest: boolean; when: string }) {
  const { t } = useTranslation('scan');
  const wifi = result.wifi;
  const shown =
    result.kind === 'product'
      ? groupProduct(result.text)
      : wifi
        ? [
            `${t('wifi.network')}  ${wifi.ssid}`,
            wifi.password && `${t('wifi.password')}  ${wifi.password}`,
            `${t('wifi.security')}  ${wifi.security || t('wifi.open')}`,
          ]
            .filter(Boolean)
            .join('\n')
        : result.text;
  const actionClass = 'h-8 px-2.5 text-[13px]';
  return (
    <li className={cn('flex flex-col gap-2 border-t border-bd px-4 py-3', latest && 'bg-acs')}>
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[12px] font-semibold',
            result.kind === 'link' ? 'bg-ok-bg text-ok' : 'bg-sf2 text-tx2',
          )}
        >
          {t(`kinds.${result.kind}`)}
        </span>
        <span className="text-[13px] text-mu">
          {formatName(result.format)} · {when}
          {result.source !== 'camera' && ` · ${t('fromFile', { name: result.source })}`}
        </span>
      </div>
      <div className="font-mono text-[14.5px] leading-normal break-all whitespace-pre-line">{shown}</div>
      <div className="flex flex-wrap gap-1.5">
        {result.kind === 'link' && result.href && (
          <a
            href={result.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-pr bg-pr px-2.5 text-[13px] font-semibold text-prf hover:opacity-90"
          >
            <Icon name="external" size={15} />
            {t('actions.open')}
          </a>
        )}
        {(result.kind === 'email' || result.kind === 'phone') && result.href && (
          <a
            href={result.href}
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-bd2 bg-sf px-2.5 text-[13px] font-semibold hover:bg-sf2"
          >
            <Icon name={result.kind === 'email' ? 'mail' : 'phone'} size={15} />
            {result.kind === 'email' ? t('actions.email') : t('actions.call')}
          </a>
        )}
        {wifi ? (
          <>
            {wifi.password && (
              <CopyButton value={wifi.password} label={t('actions.copyPassword')} className={actionClass} />
            )}
            <CopyButton value={result.text} label={t('actions.copyAll')} className={actionClass} />
          </>
        ) : (
          <CopyButton value={result.text} label={t('actions.copy')} className={actionClass} />
        )}
        {result.kind === 'product' && (
          <a
            href={`https://duckduckgo.com/?q=${encodeURIComponent(result.text)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-bd2 bg-sf px-2.5 text-[13px] font-semibold hover:bg-sf2"
          >
            <Icon name="search" size={15} />
            {t('actions.search')}
          </a>
        )}
      </div>
    </li>
  );
}
