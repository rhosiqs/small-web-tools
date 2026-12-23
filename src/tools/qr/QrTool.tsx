import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Check, Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { copyImage } from '@/lib/clipboard';
import { cn } from '@/lib/cn';
import { saveBlob, saveText } from '@/lib/download';
import { useMode } from '@/lib/useMode';
import { useStored, useStoredText } from '@/lib/useStored';
import { rasterise } from '@/tools/svg-png/svg';
import {
  BAR_HEIGHT,
  BAR_MARGIN,
  BAR_WIDTH,
  BARCODE_FORMATS,
  BARCODE_SAMPLES,
  type BarcodeFormat,
  type BarcodeStyle,
  barcodeSvg,
  checkBarcode,
  DEFAULT_BARCODE,
  isBarcodeStyle,
} from './barcode';
import {
  CONTENT_TYPES,
  type Content,
  type ContentType,
  DEFAULT_CONTENT,
  EMPTY_CONTENT,
  forStorage,
  isStoredContent,
  payload,
  type StoredContent,
  textPayload,
  upgradeContent,
  type WifiSecurity,
  withoutStoredSamples,
  withSample,
} from './content';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { BACKGROUND_COLOURS, CODE_COLOURS, PresetGlyph, Section, Swatches } from './parts';
import {
  buildQrSvg,
  DEFAULT_STYLE,
  DOT_STYLES,
  ECC_LEVELS,
  EYE_STYLES,
  isStyle,
  LOGO_SIZE,
  MARGIN,
  PRESET_IDS,
  PRESETS,
  presetOf,
  type QrStyle,
  qrMatrix,
  scanCheck,
} from './qrSvg';

registerStrings('qr', en, zh);

const QR_MODES = ['qr', 'barcode'] as const;
const TYPE_ICONS: Record<ContentType, IconName> = {
  text: 'link',
  wifi: 'wifi',
  email: 'mail',
  phone: 'phone',
};
const QR_SIZES = [512, 1024, 2048] as const;
const BAR_SCALES = [1, 2, 4] as const;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const isQrSize = (value: unknown): value is number => QR_SIZES.includes(value as 512);

interface Output {
  svg: string;
  width: number;
  height: number;
  /** Pixel size of the PNG. */
  png: [number, number];
  name: string;
}

export function QrTool() {
  const { t } = useTranslation(['qr', 'common']);
  const toast = useToast();
  const [mode, setMode] = useMode(QR_MODES, 'qr');
  const [raw, setStored] = useStored<StoredContent>('qr.content', EMPTY_CONTENT, isStoredContent);
  const stored = useMemo(() => upgradeContent(raw), [raw]);
  const [password, setPassword] = useState('');
  // biome-ignore lint/correctness/useExhaustiveDependencies: a one-time clean-up when the page opens
  useEffect(() => setStored((current) => withoutStoredSamples(upgradeContent(current))), []);
  // What the fields show (possibly empty) and what the code encodes (the greyed example when empty).
  const typed = useMemo(() => withSample({ ...stored, password }), [stored, password]);
  const content = typed.content;
  const setContent = (patch: Partial<Content>) => {
    if ('password' in patch) setPassword(patch.password ?? '');
    setStored((current) => forStorage({ ...upgradeContent(current), ...patch }));
  };
  const [style, setStyle] = useStored<QrStyle>('qr.style', DEFAULT_STYLE, isStyle);
  const updateStyle = (patch: Partial<QrStyle>) => setStyle((current) => ({ ...current, ...patch }));
  const [logo, setLogo] = useState<string | null>(null);
  const [logoError, setLogoError] = useState('');
  const [qrSize, setQrSize] = useStored<number>('qr.size', 1024, isQrSize);

  const [bar, setBar] = useStored<BarcodeStyle>('qr.barcode', DEFAULT_BARCODE, isBarcodeStyle);
  const [barTyped, setBarValue] = useStoredText('qr.barcodeValue', BARCODE_SAMPLES.code128);
  const barSample = barTyped.trim() === '';
  const barValue = barSample ? BARCODE_SAMPLES[bar.format] : barTyped;
  const isSample = mode === 'qr' ? typed.sample : barSample;
  const updateBar = (patch: Partial<BarcodeStyle>) => setBar((current) => ({ ...current, ...patch }));
  const [barScale, setBarScale] = useState<1 | 2 | 4>(2);
  const [barSvg, setBarSvg] = useState<string | null>(null);
  const [barRenderError, setBarRenderError] = useState(false);

  const stage = useRef<HTMLDivElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);

  // QR: payload → matrix → SVG. A logo forces High error correction.
  const encoded = useMemo(() => payload(content), [content]);
  const ecc = logo ? 'high' : style.ecc;
  const qr = useMemo(() => {
    if (!('value' in encoded)) return { problem: encoded.problem } as const;
    try {
      return { built: buildQrSvg(qrMatrix(encoded.value, ecc), style, logo) } as const;
    } catch {
      return { problem: 'tooLong' } as const;
    }
  }, [encoded, ecc, style, logo]);
  const scan = scanCheck(style);
  const preset = presetOf(style);

  // Barcode: check, then draw with bwip-js.
  const barChecked = useMemo(() => checkBarcode(bar.format, barValue), [bar.format, barValue]);
  useEffect(() => {
    if (mode !== 'barcode' || !('value' in barChecked)) return;
    let live = true;
    barcodeSvg(barChecked.value, bar, '#FFFFFF').then(
      (svg) => {
        if (!live) return;
        setBarSvg(svg);
        setBarRenderError(false);
      },
      () => live && setBarRenderError(true),
    );
    return () => {
      live = false;
    };
  }, [mode, barChecked, bar]);

  const output: Output | null = useMemo(() => {
    if (mode === 'qr') {
      if (!('built' in qr) || !qr.built) return null;
      const { svg, width, height } = qr.built;
      return { svg, width, height, png: [qrSize, Math.round((qrSize * height) / width)], name: 'qr-code' };
    }
    if (!barSvg || !('value' in barChecked)) return null;
    const box = /width="([\d.]+)" height="([\d.]+)"/.exec(barSvg);
    const width = Number(box?.[1] ?? 300);
    const height = Number(box?.[2] ?? 100);
    return {
      svg: barSvg,
      width,
      height,
      png: [Math.round(width * barScale), Math.round(height * barScale)],
      name: `barcode-${barChecked.value}`.replace(/[^\w-]+/g, '-'),
    };
  }, [mode, qr, qrSize, barSvg, barChecked, barScale]);

  // A data: URL needs no revoking, so it survives React's double-run of effects in development.
  const previewUrl = useMemo(
    () => (output ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(output.svg)}` : null),
    [output],
  );

  const makePng = async () => {
    if (!output) return null;
    try {
      return await rasterise(output.svg, output.png[0], output.png[1], null);
    } catch {
      toast(t('exportFailed'));
      return null;
    }
  };
  const downloadPng = async () => {
    const blob = await makePng();
    if (!blob || !output) return;
    const name = `${output.name}.png`;
    saveBlob(blob, name);
    toast(t('common:toast.downloaded', { name }));
  };
  const downloadSvg = () => {
    if (!output) return;
    const name = `${output.name}.svg`;
    saveText(output.svg, name, 'image/svg+xml');
    toast(t('common:toast.downloaded', { name }));
  };
  const copy = async () => {
    const blob = await makePng();
    if (!blob) return;
    toast((await copyImage(blob)) ? t('copied') : t('copyFailed'));
  };
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.current?.requestFullscreen?.();
  };

  const pickLogo = (file: File | undefined) => {
    if (!file) return;
    setLogoError('');
    if (!file.type.startsWith('image/')) return setLogoError(t('logoNotImage'));
    if (file.size > MAX_LOGO_BYTES) return setLogoError(t('logoTooBig'));
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      // A damaged file named .png still says image/png; only keep logos the browser can draw.
      const probe = new Image();
      probe.src = url;
      probe.decode().then(
        () => setLogo(url),
        () => setLogoError(t('logoNotImage')),
      );
    };
    reader.readAsDataURL(file);
  };

  const problem = mode === 'qr' && 'problem' in qr ? (qr.problem ?? null) : null;
  const barProblem = 'problem' in barChecked ? barChecked.problem : barRenderError ? 'render' : null;
  const addedCheckDigit =
    'value' in barChecked && barChecked.value !== barValue.trim() && /^\d+$/.test(barChecked.value)
      ? barChecked.value.at(-1)
      : null;

  const scanTone = {
    ok: 'bg-ok-bg text-ok',
    warn: 'bg-warn-bg text-warn',
    bad: 'bg-bad-bg text-bad',
  }[scan.level];
  const ratio = scan.ratio.toFixed(1);

  return (
    <ToolPage id="qr">
      <div className="flex flex-col gap-4">
        <Segmented
          label={t('modeLabel')}
          value={mode}
          onChange={setMode}
          options={QR_MODES.map((value) => ({
            value,
            label: t(`modes.${value}`),
            icon: value === 'qr' ? 'qr' : 'barcode',
          }))}
        />
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
          <aside
            aria-label={t('preview')}
            className="flex flex-col gap-4 rounded-[20px] border border-bd bg-sf p-5 lg:sticky lg:top-[calc(var(--header)+16px)] lg:order-last"
          >
            <div className="flex items-center justify-between">
              <h2 className="m-0 font-head text-[16px] font-bold">{t('preview')}</h2>
              <IconButton icon="expand" variant="ghost" label={t('fullscreen')} onClick={fullscreen} />
            </div>
            <div
              ref={stage}
              className={cn(
                'flex min-h-[300px] items-center justify-center rounded-[16px] border border-bd p-4 [&:fullscreen]:bg-white',
                mode === 'qr' && style.transparent ? 'checkerboard' : 'bg-white',
              )}
            >
              {previewUrl && output ? (
                <img
                  src={previewUrl}
                  alt={mode === 'qr' ? t('previewAlt') : t('barcodeAlt')}
                  className={cn(
                    'block max-h-full max-w-full',
                    isSample && 'opacity-40',
                    mode === 'qr' ? 'w-full max-w-[300px] [:fullscreen>&]:max-w-[80vmin]' : 'w-full',
                  )}
                  style={{ aspectRatio: `${output.width} / ${output.height}` }}
                />
              ) : (
                <p className="m-0 max-w-60 text-center text-[14px] text-mu">
                  {mode === 'qr'
                    ? problem && t(`problems.${problem}`)
                    : barProblem && t(`barcode.problems.${barProblem}`)}
                </p>
              )}
            </div>
            {mode === 'qr' && output && (
              <div
                className={cn('flex gap-2.5 rounded-[12px] px-3 py-2.5 text-[14px] leading-snug', scanTone)}
              >
                <Icon name={scan.level === 'ok' ? 'check' : 'alert'} size={18} className="mt-px shrink-0" />
                <p className="m-0">
                  <b>
                    {scan.level === 'ok'
                      ? t('scan.ok')
                      : scan.level === 'bad'
                        ? t('scan.bad')
                        : scan.inverted
                          ? t('scan.inverted')
                          : t('scan.warn')}
                  </b>{' '}
                  {scan.level === 'ok'
                    ? t('scan.okText', { ratio })
                    : scan.level === 'bad'
                      ? t('scan.badText')
                      : scan.inverted
                        ? t('scan.invertedText')
                        : t('scan.warnText', { ratio })}
                </p>
              </div>
            )}
            <div className="flex flex-col gap-2.5">
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  size="lg"
                  icon="download"
                  onClick={downloadPng}
                  disabled={!output || isSample}
                  whyDisabled={isSample ? t('common:blocked.typeFirst') : t('common:blocked.fixInput')}
                  className="flex-1"
                >
                  {t('downloadPng')}
                </Button>
                {mode === 'qr' ? (
                  <Select
                    aria-label={t('imageSize')}
                    value={String(qrSize)}
                    onChange={(event) => setQrSize(Number(event.target.value))}
                    className="w-[118px] [&_select]:h-12"
                  >
                    {QR_SIZES.map((size) => (
                      <option key={size} value={size}>
                        {t('sizeOption', { size })}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Select
                    aria-label={t('imageSize')}
                    value={String(barScale)}
                    onChange={(event) => setBarScale(Number(event.target.value) as 1 | 2 | 4)}
                    className="w-[118px] [&_select]:h-12"
                  >
                    {BAR_SCALES.map((scale) => (
                      <option key={scale} value={scale}>
                        {t('scaleOption', { scale })}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  icon="download"
                  iconSize={16}
                  onClick={downloadSvg}
                  disabled={!output || isSample}
                  whyDisabled={isSample ? t('common:blocked.typeFirst') : t('common:blocked.fixInput')}
                  className="flex-1"
                >
                  {t('svg')}
                </Button>
                <Button
                  icon="copy"
                  iconSize={16}
                  onClick={copy}
                  disabled={!output || isSample}
                  whyDisabled={isSample ? t('common:blocked.typeFirst') : t('common:blocked.fixInput')}
                  className="flex-1"
                >
                  {t('copyImage')}
                </Button>
              </div>
            </div>
          </aside>

          {mode === 'qr' ? (
            <div className="flex min-w-0 flex-col gap-4">
              <Card className="flex flex-col gap-3.5">
                <h2 className="m-0 font-head text-[18px] font-bold">{t('contentHeading')}</h2>
                <div
                  role="radiogroup"
                  aria-label={t('contentType')}
                  className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
                >
                  {CONTENT_TYPES.map((type) => {
                    const on = content.type === type;
                    return (
                      // biome-ignore lint/a11y/useSemanticElements: pill buttons styled as a radio group
                      <button
                        key={type}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setContent({ type })}
                        className={cn(
                          'flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3.5 text-[14px] font-medium',
                          on ? 'border-pr bg-pr text-prf' : 'border-bd2 bg-sf text-tx hover:bg-sf2',
                        )}
                      >
                        <Icon name={TYPE_ICONS[type]} size={16} />
                        {t(`types.${type}`)}
                      </button>
                    );
                  })}
                </div>
                <ContentFields
                  content={typed.sample ? { ...content, ...sampleBlanks(content.type) } : content}
                  setContent={setContent}
                  problem={problem}
                />
              </Card>

              <Card className="flex flex-col gap-[18px]">
                <div className="flex items-center justify-between">
                  <h2 className="m-0 font-head text-[18px] font-bold">{t('styleHeading')}</h2>
                  <Button variant="ghost" size="sm" onClick={() => setStyle(DEFAULT_STYLE)}>
                    {t('resetStyle')}
                  </Button>
                </div>
                <div className="flex flex-col gap-2">
                  <span className="text-[14px] font-medium">{t('quickStyles')}</span>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {PRESET_IDS.map((id) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={preset === id}
                        onClick={() => updateStyle(PRESETS[id])}
                        className={cn(
                          'flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-[14px] border-2 bg-sf px-1.5 pt-2.5 pb-2 text-[13px] font-medium',
                          preset === id ? 'border-ac' : 'border-bd2 hover:border-mu',
                        )}
                      >
                        <PresetGlyph id={id} />
                        {t(`presets.${id}`)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <span className="text-[14px] font-medium">{t('dots')}</span>
                    <Segmented
                      stretch
                      label={t('dots')}
                      value={style.dots}
                      onChange={(dots) => updateStyle({ dots })}
                      options={DOT_STYLES.map((value) => ({ value, label: t(`dotStyles.${value}`) }))}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <span className="text-[14px] font-medium">{t('corners')}</span>
                    <Segmented
                      stretch
                      label={t('corners')}
                      value={style.eyes}
                      onChange={(eyes) => updateStyle({ eyes })}
                      options={EYE_STYLES.map((value) => ({ value, label: t(`eyeStyles.${value}`) }))}
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-3">
                    <Swatches
                      label={t('codeColour')}
                      value={style.fg}
                      colours={CODE_COLOURS}
                      onChange={(fg) => updateStyle({ fg })}
                      aside={
                        <Check
                          label={t('gradient')}
                          checked={style.gradient}
                          onChange={(gradient) => updateStyle({ gradient })}
                          className="text-[13px] text-tx2"
                        />
                      }
                    />
                    {style.gradient && (
                      <Swatches
                        label={t('secondColour')}
                        value={style.fg2}
                        colours={CODE_COLOURS}
                        onChange={(fg2) => updateStyle({ fg2 })}
                      />
                    )}
                  </div>
                  <Swatches
                    label={t('background')}
                    value={style.bg}
                    colours={BACKGROUND_COLOURS}
                    onChange={(bg) => updateStyle({ bg, transparent: false })}
                    disabled={style.transparent}
                    aside={
                      <Check
                        label={t('transparent')}
                        checked={style.transparent}
                        onChange={(transparent) => updateStyle({ transparent })}
                        className="text-[13px] text-tx2"
                      />
                    }
                  />
                </div>
              </Card>

              <Card className="px-5 py-1.5 sm:px-5 sm:py-1.5">
                <Section icon="image" title={t('logo')} open>
                  <div className="flex flex-wrap items-center gap-3.5">
                    <div className="flex flex-[1_1_220px] gap-2">
                      <button
                        type="button"
                        onClick={() => logoInput.current?.click()}
                        className="flex min-h-[76px] flex-1 cursor-pointer items-center justify-center gap-2.5 rounded-[14px] border-[1.5px] border-dashed border-bd2 bg-sf2 px-3 text-[14px] font-medium text-tx2 hover:text-tx"
                      >
                        {logo ? (
                          <img src={logo} alt="" className="size-10 rounded-[8px] object-contain" />
                        ) : (
                          <Icon name="upload" size={18} />
                        )}
                        {logo ? t('changeLogo') : t('uploadLogo')}
                      </button>
                      {logo && (
                        <IconButton
                          icon="trash"
                          label={t('removeLogo')}
                          onClick={() => setLogo(null)}
                          className="h-auto"
                        />
                      )}
                      <input
                        ref={logoInput}
                        type="file"
                        accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif"
                        hidden
                        onChange={(event) => {
                          pickLogo(event.target.files?.[0]);
                          event.target.value = '';
                        }}
                      />
                    </div>
                    <label className="flex flex-[1_1_200px] flex-col gap-2 text-[14px] font-medium">
                      {t('logoSize', { value: style.logoSize })}
                      <input
                        type="range"
                        min={LOGO_SIZE.min}
                        max={LOGO_SIZE.max}
                        value={style.logoSize}
                        disabled={!logo}
                        onChange={(event) => updateStyle({ logoSize: Number(event.target.value) })}
                        className="accent-(--ac) disabled:opacity-40"
                      />
                    </label>
                    <p className={cn('m-0 basis-full text-[13px]', logoError ? 'text-bad' : 'text-mu')}>
                      {logoError || t('logoHint')}
                    </p>
                  </div>
                </Section>
                <Section icon="text" title={t('caption')} open>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-[14px] font-medium">
                      {t('captionText')}
                      <Input
                        value={style.caption}
                        maxLength={40}
                        placeholder="SCAN ME"
                        onChange={(event) => updateStyle({ caption: event.target.value })}
                      />
                    </label>
                    <label className="flex flex-col gap-1.5 text-[14px] font-medium">
                      {t('captionPosition')}
                      <Select
                        value={style.captionPosition}
                        onChange={(event) =>
                          updateStyle({ captionPosition: event.target.value as 'below' | 'above' })
                        }
                      >
                        <option value="below">{t('positions.below')}</option>
                        <option value="above">{t('positions.above')}</option>
                      </Select>
                    </label>
                  </div>
                </Section>
                <Section icon="sparkle" title={t('advanced')} hint={t('advancedHint')} last>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t('ecc')} hint={logo ? t('eccLocked') : undefined}>
                      {(id, describedBy) => (
                        <Select
                          id={id}
                          aria-describedby={describedBy}
                          value={ecc}
                          disabled={Boolean(logo)}
                          onChange={(event) => updateStyle({ ecc: event.target.value as QrStyle['ecc'] })}
                        >
                          {ECC_LEVELS.map((level) => (
                            <option key={level} value={level}>
                              {t(`eccLevels.${level}`)}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <label className="flex flex-col gap-2 text-[14px] font-medium">
                      {t('quietZone', { count: style.margin })}
                      <input
                        type="range"
                        min={MARGIN.min}
                        max={MARGIN.max}
                        value={style.margin}
                        onChange={(event) => updateStyle({ margin: Number(event.target.value) })}
                        className="accent-(--ac)"
                      />
                    </label>
                  </div>
                </Section>
              </Card>
            </div>
          ) : (
            <div className="flex min-w-0 flex-col gap-4">
              <Card className="flex flex-col gap-3.5">
                <h2 className="m-0 font-head text-[18px] font-bold">{t('barcode.heading')}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label={t('barcode.value')}
                    error={barProblem ? t(`barcode.problems.${barProblem}`) : undefined}
                    hint={addedCheckDigit ? t('barcode.checkAdded', { digit: addedCheckDigit }) : undefined}
                  >
                    {(id, describedBy) => (
                      <Input
                        id={id}
                        aria-describedby={describedBy}
                        aria-invalid={barProblem ? true : undefined}
                        value={barTyped}
                        placeholder={BARCODE_SAMPLES[bar.format]}
                        spellCheck={false}
                        onChange={(event) => setBarValue(event.target.value)}
                        className="font-mono"
                      />
                    )}
                  </Field>
                  <Field label={t('barcode.format')}>
                    {(id) => (
                      <Select
                        id={id}
                        value={bar.format}
                        onChange={(event) => updateBar({ format: event.target.value as BarcodeFormat })}
                      >
                        {BARCODE_FORMATS.map((format) => (
                          <option key={format} value={format}>
                            {t(`barcode.formats.${format}`)}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </div>
                <Check
                  label={t('barcode.showText')}
                  checked={bar.showText}
                  onChange={(showText) => updateBar({ showText })}
                />
              </Card>
              <Card className="flex flex-col gap-3.5">
                <h2 className="m-0 font-head text-[18px] font-bold">{t('barcode.look')}</h2>
                <Swatches
                  label={t('barcode.colour')}
                  value={bar.colour}
                  colours={CODE_COLOURS.slice(0, 5)}
                  onChange={(colour) => updateBar({ colour })}
                />
                <div className="grid gap-3 sm:grid-cols-3">
                  {(
                    [
                      ['barWidth', BAR_WIDTH, 1],
                      ['height', BAR_HEIGHT, 4],
                      ['margin', BAR_MARGIN, 2],
                    ] as const
                  ).map(([key, range, step]) => (
                    <label key={key} className="flex flex-col gap-2 text-[14px] font-medium">
                      {t(`barcode.${key}`, { value: bar[key] })}
                      <input
                        type="range"
                        min={range.min}
                        max={range.max}
                        step={step}
                        value={bar[key]}
                        onChange={(event) => updateBar({ [key]: Number(event.target.value) })}
                        className="accent-(--ac)"
                      />
                    </label>
                  ))}
                </div>
              </Card>
            </div>
          )}
        </div>
      </div>
    </ToolPage>
  );
}

function ContentFields({
  content,
  setContent,
  problem,
}: {
  content: Content;
  setContent: (patch: Partial<Content>) => void;
  problem: string | null;
}) {
  const { t } = useTranslation('qr');
  const error = problem ? t(`problems.${problem}` as 'problems.empty') : undefined;
  switch (content.type) {
    case 'text': {
      const encoded = textPayload(content.text);
      const hint =
        encoded.startsWith('https://') && !content.text.trim().startsWith('https://')
          ? t('fields.opens', { url: encoded })
          : t('fields.textHint');
      return (
        <Field label={t('fields.text')} error={error} hint={hint}>
          {(id, describedBy) => (
            <Textarea
              id={id}
              aria-describedby={describedBy}
              aria-invalid={error ? true : undefined}
              value={content.text}
              placeholder={DEFAULT_CONTENT.text}
              onChange={(event) => setContent({ text: event.target.value })}
              className="min-h-20"
            />
          )}
        </Field>
      );
    }
    case 'wifi':
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('fields.ssid')} error={problem === 'ssid' ? error : undefined}>
            {(id, describedBy) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                value={content.ssid}
                placeholder={DEFAULT_CONTENT.ssid}
                onChange={(event) => setContent({ ssid: event.target.value })}
              />
            )}
          </Field>
          <Field
            label={t('fields.password')}
            error={problem === 'password' ? error : undefined}
            hint={t('fields.passwordHint')}
          >
            {(id, describedBy) => (
              <Input
                id={id}
                type="password"
                autoComplete="off"
                aria-describedby={describedBy}
                disabled={content.security === 'nopass'}
                value={content.password}
                onChange={(event) => setContent({ password: event.target.value })}
              />
            )}
          </Field>
          <Field label={t('fields.security')}>
            {(id) => (
              <Select
                id={id}
                value={content.security}
                onChange={(event) => setContent({ security: event.target.value as WifiSecurity })}
              >
                {(['WPA', 'WEP', 'nopass'] as const).map((value) => (
                  <option key={value} value={value}>
                    {t(`fields.securities.${value}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Check
            label={t('fields.hidden')}
            checked={content.hidden}
            onChange={(hidden) => setContent({ hidden })}
            className="sm:pt-7"
          />
        </div>
      );
    case 'email':
      return (
        <div className="flex flex-col gap-3">
          <Field label={t('fields.email')} error={error}>
            {(id, describedBy) => (
              <Input
                id={id}
                type="email"
                aria-describedby={describedBy}
                aria-invalid={error ? true : undefined}
                value={content.email}
                placeholder={DEFAULT_CONTENT.email}
                onChange={(event) => setContent({ email: event.target.value })}
              />
            )}
          </Field>
          <Field
            label={
              <>
                {t('fields.subject')} <span className="font-normal text-mu">{t('fields.optional')}</span>
              </>
            }
          >
            {(id) => (
              <Input
                id={id}
                value={content.subject}
                onChange={(event) => setContent({ subject: event.target.value })}
              />
            )}
          </Field>
        </div>
      );
    case 'phone':
      return (
        <Field label={t('fields.phone')} error={error}>
          {(id, describedBy) => (
            <Input
              id={id}
              type="tel"
              aria-describedby={describedBy}
              aria-invalid={error ? true : undefined}
              value={content.phone}
              placeholder={DEFAULT_CONTENT.phone}
              onChange={(event) => setContent({ phone: event.target.value })}
            />
          )}
        </Field>
      );
  }
}

/** The fields of a type blanked again for display, so the example shows only as placeholders. */
function sampleBlanks(type: Content['type']): Partial<Content> {
  if (type === 'text') return { text: '' };
  if (type === 'wifi') return { ssid: '', password: '' };
  if (type === 'email') return { email: '', subject: '' };
  return { phone: '' };
}
