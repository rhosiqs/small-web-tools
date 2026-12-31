import { type DragEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Spinner } from '@/components/ui/Banner';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Check, Select } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { baseName, saveBlob, saveText } from '@/lib/download';
import { useStored, useStoredText } from '@/lib/useStored';
import { rasterise } from '@/tools/svg-png/svg';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { lineCount, openDrawer, prepareExport, type RenderResult } from './render';
import {
  type DiagramTheme,
  TEMPLATE_IDS,
  TEMPLATES,
  type TemplateId,
  THEME_BACKGROUND,
  THEMES,
} from './templates';

registerStrings('mermaid', en, zh);

const ZOOMS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
/** Space around the diagram inside the preview, in pixels. */
const PREVIEW_PADDING = 20;
const SCALES = ['2', '1', '4'] as const;
type Scale = (typeof SCALES)[number];
type Background = 'solid' | 'clear';

const isTheme = (value: unknown): value is DiagramTheme => THEMES.includes(value as DiagramTheme);
const isTemplate = (value: unknown): value is TemplateId => TEMPLATE_IDS.includes(value as TemplateId);
const isBackground = (value: unknown): value is Background => value === 'solid' || value === 'clear';
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isScale = (value: unknown): value is Scale => SCALES.includes(value as Scale);

type Failure = Extract<RenderResult, { ok: false }>;

export function MermaidTool() {
  const { t } = useTranslation(['mermaid', 'common']);
  const toast = useToast();
  const [typed, setSource] = useStoredText('mermaid.source', ...Object.values(TEMPLATES));
  const [template, setTemplate] = useStored<TemplateId>('mermaid.template', 'flowchart', isTemplate);
  // An empty editor previews the chosen template greyed out; it is also the editor's placeholder.
  const isSample = typed.trim() === '';
  const source = isSample ? TEMPLATES[template] : typed;
  const [theme, setTheme] = useStored<DiagramTheme>('mermaid.theme', 'default', isTheme);
  const [background, setBackground] = useStored<Background>('mermaid.background', 'solid', isBackground);
  const [scale, setScale] = useStored<Scale>('mermaid.scale', '2', isScale);
  const [loadImages, setLoadImages] = useStored('mermaid.loadImages', false, isBoolean);
  const [fileName, setFileName] = useState('diagram');
  const [svg, setSvg] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [drawer, setDrawer] = useState<Awaited<ReturnType<typeof openDrawer>> | null>(null);
  const [engineFailed, setEngineFailed] = useState(false);
  const engine = engineFailed ? 'failed' : drawer ? 'ready' : 'loading';
  const [busy, setBusy] = useState(false);
  // Until someone zooms, the diagram shrinks to fit the preview (desktop only; a phone's preview grows instead).
  const [chosenZoom, setChosenZoom] = useState<number | null>(null);
  const [previewSize, setPreviewSize] = useState<{ width: number; height: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const previewCard = useRef<HTMLElement>(null);
  const previewArea = useRef<HTMLDivElement>(null);
  const gutter = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closing = new AbortController();
    setEngineFailed(false);
    openDrawer(loadImages, closing.signal).then(
      (opened) => !closing.signal.aborted && setDrawer(opened),
      () => !closing.signal.aborted && setEngineFailed(true),
    );
    return () => {
      closing.abort();
      setDrawer(null);
    };
  }, [loadImages]);

  useEffect(() => {
    const area = previewArea.current;
    if (!area) return;
    const observer = new ResizeObserver(() => {
      const desktop = window.matchMedia('(min-width: 1024px)').matches;
      setPreviewSize(desktop ? { width: area.offsetWidth, height: area.offsetHeight } : null);
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, []);

  // Render after a short pause in typing. A failed render keeps the last good diagram on screen.
  useEffect(() => {
    if (!drawer) return;
    if (!source.trim()) {
      setSvg(null);
      setFailure(null);
      setBlocked(false);
      return;
    }
    let cancelled = false;
    setBusy(true);
    const timer = window.setTimeout(async () => {
      const result = await drawer.draw(source, theme);
      if (cancelled) return;
      setBusy(false);
      setBlocked(result.blocked);
      if (result.ok) {
        setSvg(result.svg);
        setFailure(null);
      } else {
        setFailure(result);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [source, theme, drawer]);

  const fill = background === 'solid' ? THEME_BACKGROUND[theme] : null;
  const prepared = useMemo(() => (svg ? prepareExport(svg, fill) : null), [svg, fill]);
  const lines = lineCount(typed);
  const fitZoom =
    prepared && previewSize
      ? Math.min(
          1,
          (previewSize.width - 2 * PREVIEW_PADDING) / prepared.width,
          (previewSize.height - 2 * PREVIEW_PADDING) / prepared.height,
        )
      : 1;
  const zoom = chosenZoom ?? fitZoom;

  const diagramSize = prepared ? { width: prepared.width * zoom, height: prepared.height * zoom } : undefined;
  const diagramClass = cn('m-auto transition-opacity', (failure || isSample) && 'opacity-45');

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    setSource(await file.text());
    setFileName(baseName(file.name) || 'diagram');
  };
  const onDrop = (event: DragEvent) => {
    const file = event.dataTransfer.files[0];
    if (!file) return;
    event.preventDefault();
    void openFile(file);
  };

  const pickTemplate = (id: TemplateId) => {
    const previous = typed;
    setTemplate(id);
    if (isSample || previous === TEMPLATES[id]) return;
    setSource(TEMPLATES[id]);
    toast(t('templateReplaced', { name: t(`templates.${id}`) }), () => setSource(previous));
  };

  const downloadSource = () => {
    const name = `${fileName}.mmd`;
    saveText(source, name);
    toast(t('common:toast.downloaded', { name }));
  };
  const downloadSvg = () => {
    if (!prepared) return;
    const name = `${fileName}.svg`;
    saveText(prepared.svg, name, 'image/svg+xml');
    toast(t('common:toast.downloaded', { name }));
  };
  const downloadPng = async () => {
    if (!prepared) return;
    const factor = Number(scale);
    try {
      const blob = await rasterise(
        prepared.svg,
        Math.round(prepared.width * factor),
        Math.round(prepared.height * factor),
        fill,
      );
      const name = `${fileName}.png`;
      saveBlob(blob, name);
      toast(t('common:toast.downloaded', { name }));
    } catch {
      toast(t('errors.export'));
    }
  };

  const stepZoom = (direction: 1 | -1) => {
    const next =
      direction === 1 ? ZOOMS.find((value) => value > zoom) : ZOOMS.findLast((value) => value < zoom);
    if (next) setChosenZoom(next);
  };
  const fullscreen = () => {
    const card = previewCard.current;
    if (!card) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void card.requestFullscreen?.();
  };

  const status =
    engine === 'loading' || (busy && !svg)
      ? t('status.rendering')
      : failure && svg
        ? t('status.stale')
        : svg
          ? t(blocked ? 'status.blocked' : 'status.ok')
          : '';

  const errorText = failure
    ? failure.blocked
      ? t('errors.outside')
      : failure.noType
        ? t('errors.noType')
        : failure.line
          ? t('errors.syntax')
          : t('errors.unknown')
    : '';

  return (
    <ToolPage id="mermaid" fill>
      <div className="flex flex-col gap-4 lg:grow lg:gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Select
              aria-label={t('template')}
              value={template}
              onChange={(event) => pickTemplate(event.target.value as TemplateId)}
              className="min-w-36 flex-1 sm:w-[200px] sm:flex-none"
            >
              {TEMPLATE_IDS.map((id) => (
                <option key={id} value={id}>
                  {id === template
                    ? t('templateLabel', { name: t(`templates.${id}`) })
                    : t(`templates.${id}`)}
                </option>
              ))}
            </Select>
            <Select
              aria-label={t('theme')}
              value={theme}
              onChange={(event) => setTheme(event.target.value as DiagramTheme)}
              className="min-w-36 flex-1 sm:w-[170px] sm:flex-none"
            >
              {THEMES.map((id) => (
                <option key={id} value={id}>
                  {id === theme ? t('themeLabel', { name: t(`themes.${id}`) }) : t(`themes.${id}`)}
                </option>
              ))}
            </Select>
            <Segmented
              label={t('background')}
              value={background}
              onChange={setBackground}
              options={(['solid', 'clear'] as const).map((value) => ({
                value,
                label: t(`backgrounds.${value}`),
              }))}
            />
            <Check
              label={t('loadImages')}
              checked={loadImages}
              onChange={setLoadImages}
              className="shrink-0 text-[13px] whitespace-nowrap"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              onClick={downloadSource}
              aria-label={t('downloadSource')}
              disabled={isSample}
              whyDisabled={t('common:blocked.typeFirst')}
            >
              .mmd
            </Button>
            <Button
              onClick={downloadSvg}
              aria-label={t('downloadSvg')}
              disabled={!prepared || isSample}
              whyDisabled={isSample ? t('common:blocked.typeFirst') : t('common:blocked.fixInput')}
            >
              .svg
            </Button>
            <span className="inline-flex">
              <Button
                variant="primary"
                icon="download"
                iconSize={16}
                onClick={downloadPng}
                disabled={!prepared || isSample}
                whyDisabled={isSample ? t('common:blocked.typeFirst') : t('common:blocked.fixInput')}
                aria-label={t('downloadPngFull')}
                className="rounded-r-none"
              >
                {t('downloadPng')}
              </Button>
              <span className="relative inline-flex">
                <select
                  aria-label={t('pngScale')}
                  value={scale}
                  onChange={(event) => setScale(event.target.value as Scale)}
                  className="h-10 cursor-pointer appearance-none rounded-r-[10px] border border-l-0 border-pr bg-pr pr-7 pl-3 text-[14px] font-medium text-prf outline-none focus-visible:shadow-[0_0_0_3px_var(--acs)]"
                >
                  {SCALES.map((value) => (
                    <option key={value} value={value}>
                      {value}×
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-prf">
                  <Icon name="chevron" size={14} />
                </span>
              </span>
            </span>
          </div>
        </div>

        <div className="grid gap-4 lg:min-h-[240px] lg:grow lg:basis-0 lg:grid-cols-[440px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
          <Card
            className="flex min-h-[260px] flex-col overflow-hidden p-0 sm:p-0 lg:min-h-0"
            onDragOver={(event) => event.preventDefault()}
            onDrop={onDrop}
          >
            <div className="flex items-center justify-between gap-2 border-b border-bd py-1.5 pr-2 pl-4">
              <label htmlFor="mermaid-source" className="font-head text-[16px] font-bold">
                {t('source')}
              </label>
              <div className="flex gap-0.5">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-[13px]"
                  onClick={async () => {
                    try {
                      setSource(await navigator.clipboard.readText());
                    } catch {
                      // Clipboard read refused; the person can paste with the keyboard.
                    }
                  }}
                >
                  {t('common:actions.paste')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-[13px]"
                  onClick={() => fileInput.current?.click()}
                >
                  {t('open')}
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".mmd,.mermaid,.txt,.md,text/plain"
                  hidden
                  onChange={(event) => {
                    void openFile(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </div>
            </div>
            <div className="flex min-h-0 flex-1">
              <div
                ref={gutter}
                aria-hidden="true"
                className="overflow-hidden bg-sf2 py-3 pr-2 pl-3.5 text-right font-mono text-[13.5px] leading-[1.65] text-mu select-none"
              >
                {Array.from({ length: lines }, (_, index) => (
                  <div key={index} className={cn(failure?.line === index + 1 && 'font-bold text-bad')}>
                    {index + 1}
                  </div>
                ))}
              </div>
              <textarea
                id="mermaid-source"
                value={typed}
                onChange={(event) => setSource(event.target.value)}
                onScroll={(event) => {
                  if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop;
                }}
                placeholder={TEMPLATES[template]}
                spellCheck={false}
                aria-invalid={failure ? true : undefined}
                aria-describedby={failure ? 'mermaid-error' : undefined}
                wrap="off"
                className="min-h-0 flex-1 resize-none border-0 bg-sf px-3 py-3 font-mono text-[13.5px] leading-[1.65] text-tx outline-none"
              />
            </div>
            {failure && (
              <div
                id="mermaid-error"
                role="alert"
                className="flex gap-2.5 bg-bad-bg px-3.5 py-2.5 text-[13.5px] leading-snug text-bad"
              >
                <Icon name="alert" size={18} className="mt-px shrink-0" />
                <div className="min-w-0">
                  {failure.line && !failure.blocked && <b>{t('errors.line', { line: failure.line })} </b>}
                  {errorText} {svg && t('errors.stale')}
                  {failure.detail && !failure.blocked && (
                    <code className="mt-1 block truncate font-mono text-[12px] opacity-80">
                      {failure.detail}
                    </code>
                  )}
                </div>
              </div>
            )}
          </Card>

          <Card
            ref={previewCard}
            className="flex min-h-[360px] flex-col overflow-hidden p-0 sm:p-0 lg:min-h-0"
          >
            <div className="flex items-center justify-between gap-2 border-b border-bd bg-sf py-1.5 pr-2 pl-4">
              <h2 className="m-0 font-head text-[16px] font-bold">{t('preview')}</h2>
              <div className="flex items-center gap-0.5">
                <span
                  aria-live="polite"
                  className={cn(
                    'pr-1.5 text-[13px]',
                    svg && blocked && !failure ? 'text-warn' : 'text-mu max-sm:hidden',
                  )}
                >
                  {status}
                </span>
                <IconButton
                  icon="minus"
                  variant="ghost"
                  size="sm"
                  label={t('zoomOut')}
                  onClick={() => stepZoom(-1)}
                />
                <button
                  type="button"
                  onClick={() => setChosenZoom(null)}
                  aria-label={t('zoomReset', { percent: Math.round(zoom * 100) })}
                  className="w-12 rounded-[8px] py-1 text-center font-mono text-[13px] text-mu tabular-nums hover:bg-sf2"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <IconButton
                  icon="plus"
                  variant="ghost"
                  size="sm"
                  label={t('zoomIn')}
                  onClick={() => stepZoom(1)}
                />
                <IconButton
                  icon="expand"
                  variant="ghost"
                  size="sm"
                  label={t('fullscreen')}
                  onClick={fullscreen}
                />
              </div>
            </div>
            <div
              ref={previewArea}
              className={cn('relative flex-1 overflow-auto', !fill && 'checkerboard')}
              style={fill ? { background: fill } : undefined}
            >
              {prepared ? (
                <div className="flex min-h-full min-w-full" style={{ padding: PREVIEW_PADDING }}>
                  {loadImages ? (
                    <div
                      role="img"
                      aria-label={t('diagram')}
                      className={cn('[&>svg]:block [&>svg]:h-full [&>svg]:w-full', diagramClass)}
                      style={diagramSize}
                      // Mermaid runs with securityLevel "strict", which sanitises labels and drops scripts.
                      // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitised Mermaid output
                      dangerouslySetInnerHTML={{ __html: prepared.svg }}
                    />
                  ) : (
                    // Browsers load nothing from other sites for an SVG shown as an image.
                    <img
                      alt={t('diagram')}
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(prepared.svg)}`}
                      className={cn('block max-w-none', diagramClass)}
                      style={diagramSize}
                    />
                  )}
                </div>
              ) : (
                <div className="flex h-full min-h-60 items-center justify-center p-6 text-center text-[14px] text-mu">
                  {engine === 'failed' ? (
                    <p role="alert" className="m-0 text-bad">
                      {t('loadFailed')}
                    </p>
                  ) : engine === 'loading' || busy ? (
                    <span className="flex items-center gap-2">
                      <Spinner /> {t('loading')}
                    </span>
                  ) : (
                    !failure && t('empty')
                  )}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </ToolPage>
  );
}
