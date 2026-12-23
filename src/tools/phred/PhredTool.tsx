import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Card, CardHeader } from '@/components/ui/Card';
import { Field, Input } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import {
  errorFromQ,
  fastqChar,
  formatAccuracy,
  formatProbability,
  type Offset,
  PhredError,
  type PhredInput,
  type QualitySummary,
  readQuality,
} from './phred';

registerStrings('phred', en, zh);

const MARKS = [10, 20, 30, 40, 60] as const;
const SCALE_MAX = 60;
const TABLE = [0, 3, 10, 13, 20, 30, 37, 40, 50, 60] as const;

export function PhredTool() {
  const { t, i18n } = useTranslation('phred');
  const [kind, setKind] = useState<PhredInput>('q');
  const [input, setInput] = useState('');
  const [offset, setOffset] = useState<Offset>(33);
  const last = useRef<QualitySummary>({ q: 30 });
  // Empty input works on a greyed example (Q30), shown as the placeholder.
  const sample = kind === 'q' ? '30' : kind === 'p' ? '0.001' : (fastqChar(30, offset) ?? '');
  const isSample = input.trim() === '';

  let summary: QualitySummary | null = null;
  try {
    summary = readQuality(kind, isSample ? sample : input, offset);
    last.current = summary;
  } catch (error) {
    if (!(error instanceof PhredError)) throw error;
  }
  const shown = summary ?? last.current;
  const invalid = summary === null;
  const q = shown.q;
  const p = errorFromQ(q);
  const rounded = Math.round(q);
  const number = new Intl.NumberFormat(i18n.language);

  const switchKind = (next: PhredInput) => {
    setKind(next);
    if (isSample) return;
    if (next === 'q') setInput(String(Number(q.toFixed(2))));
    else if (next === 'p') setInput(String(Number(p.toPrecision(3))));
    else setInput(fastqChar(q, offset) ?? '');
  };
  const pickQ = (value: number) => {
    setKind('q');
    setInput(String(value));
  };

  const stats = [
    ['score', `Q${Number(q.toFixed(2))}`],
    ['error', formatProbability(p)],
    ['accuracy', formatAccuracy(p)],
    ['wrong', t('oneIn', { n: number.format(Math.round(1 / p)) })],
  ] as const;
  const char = fastqChar(q, offset);

  return (
    <ToolPage id="phred" className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-4">
        <Card className="flex flex-col gap-3">
          <Field
            label={t('value')}
            hint={
              summary?.length
                ? t('stringSummary', { count: summary.length, min: summary.minQ })
                : t('formula')
            }
            error={invalid ? t(`errors.${kind}`) : undefined}
          >
            {(id, describedBy) => (
              <div className="flex flex-wrap items-center gap-2">
                <Segmented
                  label={t('kind')}
                  value={kind}
                  onChange={switchKind}
                  options={(['q', 'p', 'fastq'] as const).map((value) => ({
                    value,
                    label: t(`kinds.${value}`),
                  }))}
                />
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  value={input}
                  placeholder={sample}
                  onChange={(event) => setInput(event.target.value)}
                  inputMode={kind === 'fastq' ? 'text' : 'decimal'}
                  spellCheck={false}
                  autoComplete="off"
                  className={cn('h-12 min-w-40 flex-1 text-[20px]', kind === 'fastq' && 'font-mono')}
                />
              </div>
            )}
          </Field>
          <dl
            aria-live="polite"
            className={cn(
              'm-0 grid grid-cols-2 gap-px overflow-hidden rounded-[12px] border border-bd bg-bd sm:grid-cols-4',
              invalid && 'opacity-50',
            )}
          >
            {stats.map(([key, value]) => (
              <div key={key} className="flex flex-col gap-0.5 bg-sf px-3.5 py-2.5">
                <dt className="text-[13px] text-mu">{t(`stats.${key}`)}</dt>
                <dd className={cn('m-0 font-head text-[22px] font-bold tabular-nums', isSample && 'text-mu')}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card>
          <CardHeader
            title={t('scale')}
            actions={<span className="text-[13px] text-mu">{t('scaleHint')}</span>}
          />
          <div className="relative mt-1 mb-8 h-3">
            {/* The native slider is invisible but takes the mouse, touch and keyboard. It reaches half a
                thumb past each end, so its 24px thumb stays centred on the marker drawn below. */}
            <input
              type="range"
              min={0}
              max={SCALE_MAX}
              step={1}
              value={Math.min(SCALE_MAX, rounded)}
              aria-label={t('scaleLabel')}
              aria-valuetext={`Q${Number(q.toFixed(2))}`}
              onChange={(event) => pickQ(Number(event.target.value))}
              className="peer absolute -top-2.5 -left-3 z-10 m-0 h-8 w-[calc(100%+24px)] cursor-grab touch-pan-y appearance-none opacity-0 active:cursor-grabbing [&::-moz-range-thumb]:size-6 [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:h-8 [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:appearance-none"
            />
            <div className="h-3 rounded-full bg-[linear-gradient(90deg,#b42318,#d97706_33%,#65a30d_55%,#15803d_75%,#166534)]" />
            <div
              className="absolute -top-1.5 h-6 w-3 -translate-x-1/2 rounded-full border border-black/40 bg-white shadow peer-hover:border-black peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ac"
              style={{ left: `${Math.min(100, (q / SCALE_MAX) * 100)}%` }}
            />
            {[0, 10, 20, 30, 40, 50, 60].map((tick) => (
              <span
                key={tick}
                aria-hidden="true"
                className="absolute top-5 -translate-x-1/2 font-mono text-[11px] text-mu first-of-type:translate-x-0 last:-translate-x-full"
                style={{ left: `${(tick / SCALE_MAX) * 100}%` }}
              >
                Q{tick}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {MARKS.map((mark) => (
              <button
                key={mark}
                type="button"
                aria-pressed={!invalid && rounded === mark}
                onClick={() => pickQ(mark)}
                className={cn(
                  'h-9 cursor-pointer rounded-full border px-3 text-[14px]',
                  !invalid && rounded === mark ? 'border-pr bg-pr text-prf' : 'border-bd2 bg-sf hover:bg-sf2',
                )}
              >
                {mark === 60 ? t('marks.mapq') : `Q${mark} · ${formatAccuracy(errorFromQ(mark))}`}
              </button>
            ))}
          </div>
        </Card>
        <Card className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <h2 className="m-0 font-head text-[16px] font-bold">{t('fastqTitle')}</h2>
          <Segmented
            label={t('offset')}
            value={String(offset) as '33' | '64'}
            onChange={(value) => setOffset(Number(value) as Offset)}
            options={[
              { value: '33', label: 'Phred+33' },
              { value: '64', label: 'Phred+64' },
            ]}
          />
          <span className="flex size-11 items-center justify-center rounded-[10px] bg-sf2 font-mono text-[24px] font-semibold">
            {char ?? '—'}
          </span>
          <span className="font-mono text-[12px] text-mu">
            {t('ascii', { code: Math.round(q) + offset })}
          </span>
          <p className="m-0 min-w-56 flex-1 text-[13px] text-tx2">{t('offsetNote')}</p>
        </Card>
      </div>
      <Card className="p-0 sm:p-0">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <h2 className="m-0 font-head text-[16px] font-bold">{t('common')}</h2>
          <span className="text-[13px] text-mu">{t('tapToUse')}</span>
        </div>
        <table className="w-full border-collapse font-mono text-[14px]">
          <thead>
            <tr className="text-left text-[12px] text-mu">
              <th scope="col" className="border-b border-bd px-4 py-2 font-medium">
                {t('table.q')}
              </th>
              <th scope="col" className="border-b border-bd px-2 py-2 font-medium">
                {t('table.error')}
              </th>
              <th scope="col" className="border-b border-bd px-2 py-2 font-medium">
                {t('table.accuracy')}
              </th>
              <th scope="col" className="border-b border-bd px-4 py-2 text-right font-medium">
                +{offset}
              </th>
            </tr>
          </thead>
          <tbody>
            {TABLE.map((value) => {
              const error = errorFromQ(value);
              return (
                // Whole row clickable with a mouse; keyboard users use the button in the first cell.
                <tr
                  key={value}
                  onClick={() => pickQ(value)}
                  className={cn(
                    'cursor-pointer border-b border-bd last:border-0 hover:bg-sf2',
                    !invalid && !isSample && rounded === value && 'bg-acs',
                  )}
                >
                  <td className="p-0">
                    <button
                      type="button"
                      aria-label={t('use', { q: value })}
                      onClick={(event) => {
                        event.stopPropagation();
                        pickQ(value);
                      }}
                      className="h-[35px] w-full cursor-pointer px-4 text-left font-semibold"
                    >
                      {value}
                    </button>
                  </td>
                  <td className="px-2">{formatProbability(error)}</td>
                  <td className="px-2">{formatAccuracy(error)}</td>
                  <td className="px-4 text-right">{fastqChar(value, offset) ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </ToolPage>
  );
}
