import { type DragEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Button, IconButton } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { ColourPicker } from '@/components/ui/ColourPicker';
import { Input } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { copyImage } from '@/lib/clipboard';
import { cn } from '@/lib/cn';
import { baseName, safeFileName, saveBlob } from '@/lib/download';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { cleanSvg, MAX_SIDE, type Removed, rasterise } from './svg';

registerStrings('svg-png', en, zh);

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <rect x="10" y="10" width="100" height="100" rx="28" fill="#C2410C"/>
  <circle cx="60" cy="52" r="20" fill="#FFE6D5"/>
  <path d="M30 96c6-16 18-24 30-24s24 8 30 24" fill="#FFE6D5"/>
</svg>`;
const SCALES = [1, 2, 4, 8] as const;
type Background = 'clear' | 'white' | 'custom';

export function SvgPngTool() {
  const { t } = useTranslation(['svg-png', 'common']);
  const toast = useToast();
  const [typed, setSource] = useState('');
  // An empty editor previews a greyed example drawing, which is also the placeholder.
  const isSample = typed.trim() === '';
  const source = isSample ? SAMPLE : typed;
  const [width, setWidth] = useState(480);
  const [height, setHeight] = useState(480);
  const [locked, setLocked] = useState(true);
  const [background, setBackground] = useState<Background>('clear');
  const [colour, setColour] = useState('#FFF0C2');
  const [fileName, setFileName] = useState('');
  const [renderError, setRenderError] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const cleaned = useMemo(() => cleanSvg(source), [source]);
  const ok = typeof cleaned !== 'string';
  const ratio = ok ? cleaned.height / cleaned.width : 1;
  // A data: URL needs no revoking, so it survives React's double-run of effects in development.
  const previewUrl = useMemo(
    () => (ok ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned.svg)}` : null),
    [cleaned, ok],
  );

  // A new drawing resets the output to 4× its own size (capped), like the design default.
  const intrinsic = ok ? `${cleaned.width}x${cleaned.height}` : '';
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the intrinsic size changes
  useEffect(() => {
    if (!ok) return;
    const w = Math.min(MAX_SIDE, Math.round(cleaned.width * 4));
    setWidth(w);
    setHeight(Math.round(w * ratio));
  }, [intrinsic]);

  const fill = background === 'white' ? '#FFFFFF' : background === 'custom' ? colour : null;
  // Over the size limit, a locked ratio shrinks both sides together so the image never stretches.
  const rawW = Math.max(1, width || 1);
  const rawH = Math.max(1, height || 1);
  const shrink = locked ? Math.min(1, MAX_SIDE / rawW, MAX_SIDE / rawH) : 1;
  const outW = Math.max(1, Math.min(MAX_SIDE, Math.round(rawW * shrink)));
  const outH = Math.max(1, Math.min(MAX_SIDE, Math.round(rawH * shrink)));
  // Leaving a size field writes back the size that will really be exported.
  const settleSize = () => {
    setWidth(outW);
    setHeight(outH);
  };

  const setW = (value: number) => {
    setWidth(value);
    if (locked) setHeight(Math.round(value * ratio));
  };
  const setH = (value: number) => {
    setHeight(value);
    if (locked) setWidth(Math.round(value / ratio));
  };

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    setSource(await file.text());
    setFileName(`${baseName(file.name)}.png`);
  };
  const onDrop = (event: DragEvent) => {
    const file = event.dataTransfer.files[0];
    if (!file) return;
    event.preventDefault();
    void openFile(file);
  };

  const makePng = async () => {
    if (!ok) return null;
    try {
      setRenderError(false);
      return await rasterise(cleaned.svg, outW, outH, fill);
    } catch {
      setRenderError(true);
      return null;
    }
  };
  const download = async () => {
    const blob = await makePng();
    if (!blob) return;
    const chosen = fileName.trim() || 'image.png';
    const name = safeFileName(chosen.endsWith('.png') ? chosen : `${chosen}.png`, 'image.png');
    saveBlob(blob, name);
    toast(t('common:toast.downloaded', { name }));
  };
  const copy = async () => {
    const blob = await makePng();
    if (!blob) return;
    toast((await copyImage(blob)) ? t('copied') : t('copyFailed'));
  };

  const removedKinds = ok ? (Object.entries(cleaned.removed) as [Removed, number][]) : [];
  const removedCount = removedKinds.reduce((sum, [, n]) => sum + n, 0);
  const error = !ok ? t(`errors.${cleaned}`) : renderError ? t('errors.render') : '';

  return (
    <ToolPage id="svg-png">
      <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_300px]">
        <Card
          className="flex min-h-[420px] flex-col overflow-hidden p-0 sm:p-0"
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop}
        >
          <CardHeader
            as="label"
            htmlFor="svg-source"
            title={t('source')}
            className="mb-0 border-b border-bd px-4 py-2"
            actions={
              <>
                <Button
                  variant="ghost"
                  size="sm"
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
                <Button size="sm" icon="upload" iconSize={16} onClick={() => fileInput.current?.click()}>
                  {t('open')}
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".svg,image/svg+xml"
                  hidden
                  onChange={(event) => {
                    void openFile(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </>
            }
          />
          <textarea
            id="svg-source"
            value={typed}
            onChange={(event) => setSource(event.target.value)}
            placeholder={SAMPLE}
            spellCheck={false}
            className="min-h-60 w-full flex-1 resize-none border-0 bg-transparent px-4 py-3 font-mono text-[13.5px] leading-relaxed text-tx outline-none"
          />
          {removedCount > 0 && (
            <p className="m-0 flex items-center gap-2 bg-warn-bg px-4 py-2 text-[13px] text-warn">
              <Icon name="shield" size={15} />
              {t('removed', {
                count: removedCount,
                kinds: removedKinds.map(([kind]) => t(`kinds.${kind}`)).join(', '),
              })}
            </p>
          )}
        </Card>

        <Card className="flex min-h-[420px] flex-col overflow-hidden p-0 sm:p-0">
          <CardHeader
            title={t('preview')}
            className="mb-0 border-b border-bd px-4 py-2"
            actions={
              <span className="text-[13px] text-mu tabular-nums">
                {t('size', { width: outW, height: outH })}
              </span>
            }
          />
          <div
            className={cn('flex flex-1 items-center justify-center p-6', !fill && 'checkerboard')}
            style={fill ? { background: fill } : undefined}
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={t('preview')}
                className={cn('max-h-[360px] max-w-full object-contain', isSample && 'opacity-40')}
                style={{
                  aspectRatio: `${outW} / ${outH}`,
                  width: outW >= outH ? '100%' : 'auto',
                  height: outH > outW ? '100%' : 'auto',
                }}
              />
            ) : (
              <p
                role="alert"
                className="m-0 max-w-64 rounded-[12px] bg-sf px-4 py-3 text-center text-[14px] text-bad"
              >
                {error}
              </p>
            )}
          </div>
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="m-0 font-head text-[16px] font-bold">{t('output')}</h2>
          <div className="flex flex-col gap-1.5 text-[14px] font-medium">
            {t('scale')}
            <Segmented
              stretch
              label={t('scale')}
              value={ok ? String(Math.round((outW / cleaned.width) * 100) / 100) : ''}
              onChange={(value) => ok && setW(Math.min(MAX_SIDE, Math.round(cleaned.width * Number(value))))}
              options={SCALES.map((scale) => ({ value: String(scale), label: `${scale}×` }))}
            />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
            <label className="flex flex-col gap-1.5 text-[14px] font-medium">
              {t('width')}
              <Input
                type="number"
                min={1}
                max={MAX_SIDE}
                value={width}
                onChange={(e) => setW(Number(e.target.value))}
                onBlur={settleSize}
              />
            </label>
            <IconButton
              icon="link"
              variant="ghost"
              label={t('lockRatio')}
              aria-pressed={locked}
              onClick={() => setLocked((v) => !v)}
              className={cn(locked ? 'text-ac' : 'text-mu')}
            />
            <label className="flex flex-col gap-1.5 text-[14px] font-medium">
              {t('height')}
              <Input
                type="number"
                min={1}
                max={MAX_SIDE}
                value={height}
                onChange={(e) => setH(Number(e.target.value))}
                onBlur={settleSize}
              />
            </label>
          </div>
          <div className="flex flex-col gap-1.5 text-[14px] font-medium">
            {t('background')}
            <Segmented
              stretch
              label={t('background')}
              value={background}
              onChange={setBackground}
              options={(['clear', 'white', 'custom'] as const).map((value) => ({
                value,
                label: t(`backgrounds.${value}`),
              }))}
            />
            {background === 'custom' && (
              <ColourPicker
                value={colour}
                onChange={setColour}
                label={t('backgroundColour')}
                className="w-full"
                trigger={
                  <span className="flex h-9 w-full min-w-0 items-center gap-2 rounded-[8px] border border-bd2 bg-sf px-1.5">
                    <span
                      className="size-6 shrink-0 rounded-[6px] border border-bd"
                      style={{ background: colour }}
                    />
                    <span className="font-mono text-[13.5px] text-tx2">{colour.toUpperCase()}</span>
                  </span>
                }
              />
            )}
          </div>
          <label className="flex flex-col gap-1.5 text-[14px] font-medium">
            {t('fileName')}
            <Input
              value={fileName}
              placeholder="image.png"
              onChange={(event) => setFileName(event.target.value)}
            />
          </label>
          <p className="m-0 mt-auto text-[13px] text-mu">
            {t('megapixels', { mp: ((outW * outH) / 1e6).toFixed(2), max: MAX_SIDE.toLocaleString() })}
          </p>
          <Button
            variant="primary"
            size="lg"
            icon="download"
            onClick={download}
            disabled={!ok || isSample}
            whyDisabled={isSample ? t('common:blocked.typeFirst') : t('common:blocked.fixInput')}
          >
            {t('download')}
          </Button>
          <Button
            icon="copy"
            onClick={copy}
            disabled={!ok || isSample}
            whyDisabled={isSample ? t('common:blocked.typeFirst') : t('common:blocked.fixInput')}
          >
            {t('copyImage')}
          </Button>
          {renderError && (
            <p role="alert" className="m-0 text-[13px] text-bad">
              {t('errors.render')}
            </p>
          )}
        </Card>
      </div>
    </ToolPage>
  );
}
