import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Temporal } from 'temporal-polyfill';
import { ToolPage } from '@/components/layout/ToolPage';
import { Skeleton } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateInput, TimeInput } from '@/components/ui/DateInput';
import { Check, Input, Select } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { Stats } from '@/components/ui/Stats';
import { registerStrings } from '@/i18n';
import { type TemporalApi, useTemporal } from '@/lib/temporal';
import { useMode } from '@/lib/useMode';
import { addToDate, clock, diffDates, diffTimes, MAX_AMOUNT, UNITS, type Unit } from './dates';
import en from './i18n/en';
import zh from './i18n/zh-TW';

registerStrings('date', en, zh);

const MODES = ['dates', 'times', 'add'] as const;
const fieldLabel = 'flex min-w-0 flex-col gap-1.5 text-[14px] font-medium';
const bigInput = 'h-12 text-[16px]';

function useLongDate() {
  const { i18n } = useTranslation();
  return (date: Temporal.PlainDate) =>
    date.toLocaleString(i18n.language, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
}

export function DateTool() {
  const { t } = useTranslation('date');
  const [mode, setMode] = useMode(MODES, 'dates');
  const T = useTemporal();
  return (
    <ToolPage
      id="date"
      tabs={MODES.map((value) => ({ value, label: t(`tabs.${value}`) }))}
      tab={mode}
      onTab={setMode}
    >
      {!T ? (
        <Skeleton className="h-48" />
      ) : mode === 'dates' ? (
        <BetweenDates T={T} />
      ) : mode === 'times' ? (
        <BetweenTimes T={T} />
      ) : (
        <AddSubtract T={T} />
      )}
    </ToolPage>
  );
}

function BetweenDates({ T }: { T: TemporalApi }) {
  const id = useId();
  const { t, i18n } = useTranslation('date');
  const longDate = useLongDate();
  const today = T.Now.plainDateISO();
  const [start, setStart] = useState(() => today.toString());
  const [end, setEnd] = useState(() => today.with({ month: 1, day: 1 }).add({ years: 1 }).toString());
  const [inclusive, setInclusive] = useState(false);
  const diff = diffDates(T, start, end, inclusive);
  const n = (value: number) => value.toLocaleString(i18n.language);
  const join = (parts: string[]) => parts.join(t('sep'));

  return (
    <Card className="flex flex-col gap-3.5">
      <div className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
        <div className={fieldLabel}>
          <label htmlFor={`${id}-start`}>{t('start')}</label>
          <DateInput id={`${id}-start`} value={start} onChange={setStart} />
        </div>
        <div className={fieldLabel}>
          <label htmlFor={`${id}-end`}>{t('end')}</label>
          <DateInput id={`${id}-end`} value={end} onChange={setEnd} />
        </div>
        <Button size="lg" onClick={() => setStart(today.toString())}>
          {t('today')}
        </Button>
        <Check label={t('inclusive')} checked={inclusive} onChange={setInclusive} className="h-12" />
      </div>
      {diff ? (
        <Stats
          live
          items={[
            {
              lead: true,
              label: t('difference'),
              value: `${diff.sign < 0 ? '−' : ''}${t('units.days', { count: diff.days })}`,
              note: `${longDate(T.PlainDate.from(start))} → ${longDate(T.PlainDate.from(end))}`,
            },
            {
              label: t('ymd'),
              value: join(
                [
                  diff.years ? t('units.years', { count: diff.years }) : '',
                  diff.months ? t('units.months', { count: diff.months }) : '',
                  t('units.days', { count: diff.remainderDays }),
                ].filter(Boolean),
              ),
            },
            {
              label: t('weeks'),
              value: join([
                t('units.weeks', { count: diff.weeks }),
                t('units.days', { count: diff.weekRemainder }),
              ]),
            },
            { label: t('workingDays'), value: t('units.days', { count: diff.workingDays }) },
            { label: t('hours'), value: n(diff.hours) },
          ]}
        />
      ) : (
        <p role="alert" className="m-0 text-[14px] text-bad">
          {t('invalidDate')}
        </p>
      )}
      {diff && diff.sign < 0 && <p className="m-0 text-[13px] text-mu">{t('earlier')}</p>}
    </Card>
  );
}

const SAMPLE_AMOUNT = 90;

function BetweenTimes({ T }: { T: TemporalApi }) {
  const id = useId();
  const { t, i18n } = useTranslation('date');
  const [start, setStart] = useState('09:00:00');
  const [end, setEnd] = useState(() => T.Now.plainTimeISO().toString({ smallestUnit: 'second' }));
  const diff = diffTimes(start, end);
  const n = (value: number, digits = 0) =>
    value.toLocaleString(i18n.language, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return (
    <Card className="flex flex-col gap-3.5">
      <div className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <div className={fieldLabel}>
          <label htmlFor={`${id}-start`}>{t('startTime')}</label>
          <TimeInput id={`${id}-start`} value={start} onChange={setStart} />
        </div>
        <div className={fieldLabel}>
          <label htmlFor={`${id}-end`}>{t('endTime')}</label>
          <TimeInput id={`${id}-end`} value={end} onChange={setEnd} />
        </div>
        <Button size="lg" onClick={() => setEnd(T.Now.plainTimeISO().toString({ smallestUnit: 'second' }))}>
          {t('now')}
        </Button>
      </div>
      {diff ? (
        <Stats
          live
          items={[
            {
              lead: true,
              mono: true,
              label: t('duration'),
              value: clock(diff.seconds),
              note: diff.nextDay
                ? t('nextDay')
                : t('durationParts', {
                    h: Math.floor(diff.seconds / 3600),
                    m: Math.floor((diff.seconds % 3600) / 60),
                    s: diff.seconds % 60,
                  }),
            },
            { label: t('inHours'), value: n(diff.seconds / 3600, 2) },
            { label: t('inMinutes'), value: n(Math.round(diff.seconds / 60)) },
            { label: t('inSeconds'), value: n(diff.seconds) },
          ]}
        />
      ) : (
        <p role="alert" className="m-0 text-[14px] text-bad">
          {t('invalidTime')}
        </p>
      )}
    </Card>
  );
}

function AddSubtract({ T }: { T: TemporalApi }) {
  const id = useId();
  const { t, i18n } = useTranslation('date');
  const longDate = useLongDate();
  const today = T.Now.plainDateISO();
  const [start, setStart] = useState(() => today.toString());
  const [sign, setSign] = useState<'+' | '-'>('+');
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState<Unit>('days');
  // An empty amount works on a greyed example, shown as the placeholder.
  const isSample = amount.trim() === '';
  const parsed = isSample ? SAMPLE_AMOUNT : /^\s*\d+\s*$/.test(amount) ? Number(amount) : Number.NaN;
  const result = Number.isNaN(parsed) ? null : addToDate(T, start, sign === '+' ? parsed : -parsed, unit);
  const fromToday = result ? today.until(result, { largestUnit: 'days' }).days : 0;
  return (
    <Card className="flex flex-col gap-3.5">
      <div className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_auto_140px_180px]">
        <div className={fieldLabel}>
          <label htmlFor={`${id}-start`}>{t('start')}</label>
          <DateInput id={`${id}-start`} value={start} onChange={setStart} />
        </div>
        <Segmented
          label={t('direction')}
          value={sign}
          onChange={setSign}
          className="h-12 items-center"
          options={[
            { value: '+', label: <span className="w-6 text-[18px]">+</span> },
            { value: '-', label: <span className="w-6 text-[18px]">−</span> },
          ]}
        />
        <label className={fieldLabel}>
          {t('amount')}
          <Input
            inputMode="numeric"
            value={amount}
            placeholder={String(SAMPLE_AMOUNT)}
            aria-invalid={Number.isNaN(parsed)}
            onChange={(event) => setAmount(event.target.value)}
            className={`${bigInput} font-mono`}
          />
        </label>
        <label className={fieldLabel}>
          {t('unit')}
          <Select
            value={unit}
            onChange={(event) => setUnit(event.target.value as Unit)}
            className="[&_select]:h-12"
          >
            {UNITS.map((value) => (
              <option key={value} value={value}>
                {t(`unitNames.${value}`)}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {result ? (
        <Stats
          live
          muted={isSample}
          items={[
            { lead: true, label: t('result'), value: longDate(result) },
            {
              label: t('fromToday'),
              value:
                fromToday === 0
                  ? t('isToday')
                  : fromToday > 0
                    ? t('inDays', { count: fromToday })
                    : t('daysAgo', { count: -fromToday }),
            },
          ]}
        />
      ) : (
        <p role="alert" className="m-0 text-[14px] text-bad">
          {Number.isNaN(parsed)
            ? t('invalidAmount')
            : Math.abs(parsed) > MAX_AMOUNT
              ? t('amountTooBig', { max: MAX_AMOUNT.toLocaleString(i18n.language) })
              : !start
                ? t('invalidStart')
                : t('outOfRange')}
        </p>
      )}
      {(unit === 'months' || unit === 'years') && <p className="m-0 text-[13px] text-mu">{t('monthEnd')}</p>}
    </Card>
  );
}
