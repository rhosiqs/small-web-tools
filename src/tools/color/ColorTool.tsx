import type { Rgb } from 'culori';
import { type KeyboardEvent, type PointerEvent, useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { IconButton } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { Input } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { isStringArray } from '@/lib/storage';
import { useStored } from '@/lib/useStored';
import {
  contrast,
  FORMATS,
  formatAll,
  fromHsv,
  type Grade,
  type Hsv,
  hexOf,
  hsvOf,
  parseColor,
  STANDARD_SWATCHES,
  SWATCH_ROWS,
  scale,
} from './color';
import en from './i18n/en';
import zh from './i18n/zh-TW';

registerStrings('color', en, zh);

const DEFAULT = '#C2410C';
const isString = (value: unknown): value is string => typeof value === 'string';
type PickMode = 'swatches' | 'free';
const isPickMode = (value: unknown): value is PickMode => value === 'swatches' || value === 'free';
const GRADE_PILL: Record<Grade, string> = {
  AAA: 'bg-ok-bg text-ok',
  AA: 'bg-ok-bg text-ok',
  'AA-large': 'bg-warn-bg text-warn',
  fail: 'bg-bad-bg text-bad',
};

interface EyeDropperResult {
  sRGBHex: string;
}
declare global {
  interface Window {
    EyeDropper?: new () => { open: () => Promise<EyeDropperResult> };
  }
}

export function ColorTool() {
  const { t } = useTranslation(['color', 'common']);
  const [saved, setSaved] = useStored('color.last', DEFAULT, isString);
  const [recent, setRecent] = useStored<string[]>('color.recent', [], isStringArray);
  const [pickMode, setPickMode] = useStored<PickMode>('color.pickMode', 'swatches', isPickMode);
  const [text, setText] = useState(saved);
  const [color, setColor] = useState<Rgb>(() => parseColor(saved) ?? parseColor(DEFAULT)!);
  const [hsv, setHsv] = useState<Hsv>(() => hsvOf(color));
  const valid = parseColor(text) !== null;

  const remember = useCallback(
    (hex: string) => {
      setSaved(hex);
      setRecent((previous) => [hex, ...previous.filter((item) => item !== hex)].slice(0, 10));
    },
    [setSaved, setRecent],
  );

  const applyText = (value: string) => {
    setText(value);
    const parsed = parseColor(value);
    if (!parsed) return;
    setColor(parsed);
    setHsv((previous) => {
      const next = hsvOf(parsed);
      return next.s === 0 || next.v === 0 ? { ...next, h: previous.h } : next;
    });
  };
  const applyHex = (hex: string) => {
    applyText(hex);
    remember(hex);
  };
  const applyPicker = (next: Hsv) => {
    const rgb = fromHsv(next);
    setHsv(next);
    setColor(rgb);
    setText(hexOf(rgb));
  };

  const formats = useMemo(() => formatAll(color), [color]);
  const steps = useMemo(() => scale(color), [color]);
  const hex = hexOf(color);
  const pure = hexOf(fromHsv({ h: hsv.h, s: 1, v: 1 }));
  const eyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window;

  const pickFromScreen = async () => {
    if (!window.EyeDropper) return;
    try {
      const result = await new window.EyeDropper().open();
      applyHex(result.sRGBHex.toUpperCase());
    } catch {
      // The person pressed Escape; nothing to do.
    }
  };

  return (
    <ToolPage id="color">
      <div className="grid items-start gap-4 lg:grid-cols-[380px_minmax(0,1fr)]">
        <Card className="flex flex-col gap-3">
          <Segmented
            value={pickMode}
            onChange={setPickMode}
            label={t('pickMode')}
            stretch
            size="sm"
            options={[
              { value: 'swatches', label: t('swatches'), icon: 'grid' },
              { value: 'free', label: t('free'), icon: 'palette' },
            ]}
          />
          {pickMode === 'swatches' ? (
            <Swatches current={hex} onPick={applyHex} />
          ) : (
            <>
              <SvArea
                hsv={hsv}
                pure={pure}
                onChange={applyPicker}
                onCommit={() => remember(hexOf(fromHsv(hsv)))}
              />
              <input
                type="range"
                min={0}
                max={359}
                value={Math.round(hsv.h)}
                aria-label={t('hue')}
                onChange={(event) => applyPicker({ ...hsv, h: Number(event.target.value) })}
                onPointerUp={() => remember(hex)}
                className="hue-slider h-3.5 w-full"
              />
            </>
          )}
          <div className="flex items-center gap-2">
            <span className="size-10 shrink-0 rounded-[10px] border border-bd" style={{ background: hex }} />
            <Input
              aria-label={t('input')}
              aria-invalid={!valid}
              aria-describedby="color-hint"
              value={text}
              spellCheck={false}
              onChange={(event) => applyText(event.target.value)}
              onBlur={() => valid && remember(hex)}
              className="font-mono"
            />
            {eyeDropper && (
              <IconButton
                icon="sparkle"
                label={t('eyedropper')}
                onClick={pickFromScreen}
                className="shrink-0"
              />
            )}
          </div>
          <p
            id="color-hint"
            className={cn('m-0 text-[13px]', valid ? 'text-mu' : 'text-bad')}
            role={valid ? undefined : 'alert'}
          >
            {valid ? t('hint') : t('invalid')}
          </p>
          {recent.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-mu">{t('recent')}</span>
                <button
                  type="button"
                  onClick={() => setRecent([])}
                  className="cursor-pointer text-[13px] text-tx2 underline-offset-2 hover:text-tx hover:underline"
                >
                  {t('clearRecent')}
                </button>
              </div>
              <div className="grid grid-cols-10 gap-1.5">
                {recent.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-label={t('useColour', { hex: item })}
                    title={item}
                    onClick={() => applyHex(item)}
                    className="aspect-square cursor-pointer rounded-[8px] border border-bd"
                    style={{ background: item }}
                  />
                ))}
              </div>
            </div>
          )}
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <dl aria-label={t('formats')} className="m-0 overflow-hidden rounded-[16px] border border-bd bg-sf">
            {FORMATS.map((format) => (
              <div
                key={format}
                className="grid min-h-[50px] grid-cols-[64px_minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-bd pr-2 pl-4 last:border-b-0 max-sm:grid-cols-[56px_minmax(0,1fr)_auto]"
              >
                <dt className="text-[13px] font-semibold text-mu uppercase">{format}</dt>
                <dd className="m-0 truncate font-mono text-[16px] font-medium">{formats[format]}</dd>
                <dd className="m-0 text-[13px] text-mu max-sm:hidden">{t(`notes.${format}`)}</dd>
                <dd className="m-0">
                  <CopyButton
                    value={formats[format]}
                    variant="ghost"
                    iconOnly
                    label={t('copyFormat', { format: format.toUpperCase() })}
                  />
                </dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ['onWhite', '#FFFFFF'],
                ['onBlack', '#000000'],
              ] as const
            ).map(([key, background]) => {
              const result = contrast(color, background);
              return (
                <Card key={key} className="flex items-center gap-4 p-3 sm:p-3">
                  <span
                    aria-hidden="true"
                    className="flex h-14 w-[88px] shrink-0 items-center justify-center rounded-[10px] border border-bd font-head text-[20px] font-bold"
                    style={{ background, color: hex }}
                  >
                    Aa
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] text-mu">{t(key)}</div>
                    <div className="font-head text-[20px] font-bold tabular-nums">
                      {t('ratio', { ratio: result.ratio.toFixed(2) })}
                    </div>
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[12px] font-semibold',
                      GRADE_PILL[result.grade],
                    )}
                  >
                    {t(`grades.${result.grade}`)}
                  </span>
                </Card>
              );
            })}
          </div>
          <Card className="sm:p-3.5">
            <CardHeader
              title={t('scale')}
              actions={<span className="text-[13px] text-mu">{t('tapToUse')}</span>}
            />
            <div className="grid grid-cols-11 overflow-hidden rounded-[10px]">
              {steps.map((step, index) => (
                <button
                  key={`${index}-${step.hex}`}
                  type="button"
                  aria-label={t('useColour', { hex: step.hex })}
                  aria-current={step.self || undefined}
                  title={step.hex}
                  onClick={() => applyHex(step.hex)}
                  className={cn(
                    'h-11 cursor-pointer',
                    step.self && 'shadow-[inset_0_0_0_3px_var(--sf),inset_0_0_0_5px_var(--tx)]',
                  )}
                  style={{ background: step.hex }}
                />
              ))}
            </div>
          </Card>
        </div>
      </div>
    </ToolPage>
  );
}

function SvArea({
  hsv,
  pure,
  onChange,
  onCommit,
}: {
  hsv: Hsv;
  pure: string;
  onChange: (hsv: Hsv) => void;
  onCommit: () => void;
}) {
  const { t } = useTranslation('color');
  const area = useRef<HTMLDivElement>(null);
  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = area.current!.getBoundingClientRect();
    const s = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const v = 1 - Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    onChange({ h: hsv.h, s, v });
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 0.1 : 0.01;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    onChange({
      h: hsv.h,
      s: Math.min(1, Math.max(0, hsv.s + move[0])),
      v: Math.min(1, Math.max(0, hsv.v + move[1])),
    });
  };
  return (
    <div
      ref={area}
      role="slider"
      tabIndex={0}
      aria-label={t('picker')}
      aria-valuetext={t('pickerValue', { s: Math.round(hsv.s * 100), v: Math.round(hsv.v * 100) })}
      aria-valuenow={Math.round(hsv.s * 100)}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        fromPointer(event);
      }}
      onPointerMove={(event) => event.buttons === 1 && fromPointer(event)}
      onPointerUp={onCommit}
      onKeyDown={onKey}
      onKeyUp={onCommit}
      className="relative aspect-[346/220] w-full cursor-crosshair touch-none rounded-[12px]"
      style={{
        background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pure})`,
      }}
    >
      <span
        className="pointer-events-none absolute size-[22px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35)]"
        style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
      />
    </div>
  );
}

function Swatches({ current, onPick }: { current: string; onPick: (hex: string) => void }) {
  const { t } = useTranslation('color');
  const swatch = (hex: string) => (
    <button
      key={hex}
      type="button"
      aria-label={t('useColour', { hex })}
      aria-pressed={hex === current}
      title={hex}
      onClick={() => onPick(hex)}
      className={cn(
        'aspect-square w-full cursor-pointer rounded-[6px] border border-black/10 transition-transform hover:scale-110 dark:border-white/15',
        hex === current && 'ring-2 ring-ac ring-offset-2 ring-offset-sf',
      )}
      style={{ background: hex }}
    />
  );
  return (
    <div className="flex flex-col gap-2">
      <fieldset aria-label={t('swatches')} className="m-0 grid min-w-0 grid-cols-10 gap-1.5 border-0 p-0">
        {SWATCH_ROWS.flat().map(swatch)}
      </fieldset>
      <span className="text-[13px] text-mu">{t('standard')}</span>
      <fieldset aria-label={t('standard')} className="m-0 grid min-w-0 grid-cols-10 gap-1.5 border-0 p-0">
        {STANDARD_SWATCHES.map(swatch)}
      </fieldset>
    </div>
  );
}
