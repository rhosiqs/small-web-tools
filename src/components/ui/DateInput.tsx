import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { controlClass } from './Field';
import { Icon } from './Icon';

/** Dates are ISO strings (YYYY-MM-DD). Day arithmetic runs in UTC so time zones never shift a day. */
const DAY = 86_400_000;

export function parseIsoDate(text: string): string | null {
  const match = /^\s*(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\s*$/.exec(text);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(2000, m - 1, d));
  // Date.UTC maps years 0–99 to 1900–1999, so set the year separately.
  date.setUTCFullYear(y, m - 1, d);
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return iso(date);
}

const iso = (date: Date) => date.toISOString().slice(0, 10);
const fromIso = (value: string) => new Date(`${value}T00:00:00Z`);
const addDays = (value: string, days: number) => iso(new Date(fromIso(value).getTime() + days * DAY));

function addMonths(value: string, months: number): string {
  const date = fromIso(value);
  const day = date.getUTCDate();
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return iso(target);
}

/** The 42 days (6 weeks, Sunday first) shown for the month that contains `value`. */
export function monthGrid(value: string): string[] {
  const date = fromIso(value);
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  const start = first.getTime() - first.getUTCDay() * DAY;
  return Array.from({ length: 42 }, (_, i) => iso(new Date(start + i * DAY)));
}

function localToday(): string {
  const now = new Date();
  return iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

interface DateInputProps {
  value: string;
  /** Called with the ISO date, or with '' while the typed text is not a real date. */
  onChange: (value: string) => void;
  className?: string;
  id?: string;
}

/**
 * A typed date field (YYYY-MM-DD) with a calendar in the site's own style, replacing the
 * browser's date picker. Keyboard: arrows move by day or week, Page Up/Down by month,
 * Home/End to the week's ends, Enter picks, Escape closes.
 */
export function DateInput({ value, onChange, className, id }: DateInputProps) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState(value);
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(value);
  const root = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLTableElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  // Follow outside changes (Today, swap) without rewriting what is being typed. An empty value
  // means the typed text is not a date yet, so the text stays for the person to fix.
  useEffect(
    () => setDraft((current) => ((parseIsoDate(current) ?? '') === value ? current : value)),
    [value],
  );

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: move focus whenever the focused day changes
  useEffect(() => {
    if (open) grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }, [open, focus]);

  const valid = parseIsoDate(draft);
  const today = localToday();
  const anchor = parseIsoDate(value) ?? today;
  const days = monthGrid(focus);
  const month = fromIso(focus).getUTCMonth();
  const title = new Intl.DateTimeFormat(i18n.language, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(fromIso(focus));
  const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: 'narrow', timeZone: 'UTC' });
  const longDay = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full', timeZone: 'UTC' });

  const show = () => {
    setFocus(anchor);
    setOpen(true);
  };
  const pick = (day: string) => {
    onChange(day);
    setOpen(false);
    toggle.current?.focus();
  };
  const onGridKey = (event: KeyboardEvent) => {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focus, event.shiftKey ? 12 : 1),
      Home: () => addDays(focus, -fromIso(focus).getUTCDay()),
      End: () => addDays(focus, 6 - fromIso(focus).getUTCDay()),
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      setFocus(move());
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      toggle.current?.focus();
    }
  };

  return (
    <div ref={root} className={cn('relative min-w-0', className)}>
      <input
        id={id}
        value={draft}
        inputMode="numeric"
        placeholder="YYYY-MM-DD"
        aria-invalid={valid ? undefined : true}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(parseIsoDate(event.target.value) ?? '');
        }}
        onBlur={() => {
          const parsed = parseIsoDate(draft);
          if (parsed) setDraft(parsed);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && event.altKey) {
            event.preventDefault();
            show();
          }
        }}
        className={cn(controlClass, 'h-12 pr-12 text-[16px] tabular-nums')}
      />
      <button
        ref={toggle}
        type="button"
        aria-label={t('picker.open')}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => (open ? setOpen(false) : show())}
        className="absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[8px] text-tx2 hover:bg-sf2 hover:text-tx"
      >
        <Icon name="calendar" size={18} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className="absolute top-[calc(100%+6px)] left-0 z-40 w-[296px] rounded-[14px] border border-bd bg-sf p-3 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.35)]"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              aria-label={t('picker.prev')}
              onClick={() => setFocus(addMonths(focus, -1))}
              className="flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-tx2 hover:bg-sf2"
            >
              <Icon name="chevron" size={16} className="rotate-90" />
            </button>
            <p id={titleId} aria-live="polite" className="m-0 font-head text-[15px] font-bold">
              {title}
            </p>
            <button
              type="button"
              aria-label={t('picker.next')}
              onClick={() => setFocus(addMonths(focus, 1))}
              className="flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-tx2 hover:bg-sf2"
            >
              <Icon name="chevron" size={16} className="-rotate-90" />
            </button>
          </div>
          <table
            ref={grid}
            aria-labelledby={titleId}
            onKeyDown={onGridKey}
            className="w-full table-fixed border-separate border-spacing-0.5"
          >
            <thead>
              <tr>
                {days.slice(0, 7).map((day) => (
                  <th key={day} scope="col" className="h-7 text-[12px] font-semibold text-mu">
                    {weekday.format(fromIso(day))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 6 }, (_, week) => (
                <tr key={days[week * 7]}>
                  {days.slice(week * 7, week * 7 + 7).map((day) => {
                    const outside = fromIso(day).getUTCMonth() !== month;
                    const selected = day === value;
                    return (
                      <td key={day} className="p-0">
                        <button
                          type="button"
                          tabIndex={day === focus ? 0 : -1}
                          aria-label={longDay.format(fromIso(day))}
                          aria-current={day === today ? 'date' : undefined}
                          aria-pressed={selected}
                          onClick={() => pick(day)}
                          className={cn(
                            'flex h-9 w-full cursor-pointer items-center justify-center rounded-[8px] text-[14px] tabular-nums',
                            selected
                              ? 'bg-pr font-bold text-prf'
                              : day === today
                                ? 'font-bold text-ac ring-1 ring-ac ring-inset hover:bg-sf2'
                                : outside
                                  ? 'text-mu hover:bg-sf2'
                                  : 'text-tx hover:bg-sf2',
                          )}
                        >
                          {fromIso(day).getUTCDate()}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex justify-end border-bd border-t pt-2">
            <button
              type="button"
              onClick={() => pick(today)}
              className="h-8 cursor-pointer rounded-[8px] px-3 text-[13.5px] font-semibold text-ac hover:bg-acs"
            >
              {t('picker.today')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function normaliseTime(text: string): string | null {
  const match = /^\s*(\d{1,2})[:：.](\d{2})(?:[:：.](\d{2}))?\s*$/.exec(text);
  if (!match) return null;
  const [h, m, s] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  if (h > 23 || m > 59 || s > 59) return null;
  return [h, m, s].map((part) => String(part).padStart(2, '0')).join(':');
}

/**
 * A typed time field (HH:MM:SS, seconds optional) in place of the browser's time picker.
 * `onChange` gets '' while the typed text is not a real time.
 */
export function TimeInput({
  value,
  onChange,
  className,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  id?: string;
}) {
  const [draft, setDraft] = useState(value);
  // As in DateInput: an empty value means the typed text is not a time yet, so it stays to be fixed.
  useEffect(
    () => setDraft((current) => ((normaliseTime(current) ?? '') === value ? current : value)),
    [value],
  );
  const normalise = normaliseTime;
  return (
    <input
      id={id}
      value={draft}
      placeholder="HH:MM:SS"
      autoComplete="off"
      spellCheck={false}
      aria-invalid={normalise(draft) ? undefined : true}
      onChange={(event) => {
        setDraft(event.target.value);
        onChange(normalise(event.target.value) ?? '');
      }}
      onBlur={() => {
        const parsed = normalise(draft);
        if (parsed) setDraft(parsed);
      }}
      className={cn(controlClass, 'h-12 text-[16px] tabular-nums', className)}
    />
  );
}
