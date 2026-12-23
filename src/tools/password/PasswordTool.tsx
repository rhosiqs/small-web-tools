import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Button, IconButton } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { Check, Input, Select } from '@/components/ui/Field';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { useMode } from '@/lib/useMode';
import { useStored } from '@/lib/useStored';
import {
  CHAR_SET_IDS,
  DEFAULT_SETTINGS,
  type Duration,
  entropyBits,
  generate,
  humanDuration,
  isSettings,
  type Kind,
  LENGTH_LIMITS,
  type Level,
  levelFromBits,
  type Settings,
} from './generate';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { loadChecker, type StrengthResult } from './strength';

registerStrings('password', en, zh);

const MODES = ['generate', 'check'] as const;
const BATCH = 6;
const LEVEL_COLOR = ['var(--bad)', 'var(--warn)', 'var(--ok)', 'var(--ok)'] as const;
const LEVEL_PILL = [
  'bg-bad-bg text-bad',
  'bg-warn-bg text-warn',
  'bg-ok-bg text-ok',
  'bg-ok-bg text-ok',
] as const;
const SEPARATORS = [
  ['-', 'dash'],
  [' ', 'space'],
  ['.', 'dot'],
  ['_', 'underscore'],
] as const;

let wordList: Promise<readonly string[]> | undefined;
const loadWords = () => {
  wordList ??= import('./effWords').then((module) => module.EFF_WORDS);
  return wordList;
};

function StrengthBar({ level, label }: { level: Level | null; label: string }) {
  return (
    <div className="grid flex-1 grid-cols-4 gap-1" role="img" aria-label={label}>
      {[0, 1, 2, 3].map((index) => (
        <span
          key={index}
          className="h-1.5 rounded-[3px]"
          style={{ background: level !== null && index <= level ? LEVEL_COLOR[level] : 'var(--sf2)' }}
        />
      ))}
    </div>
  );
}

export function PasswordTool() {
  const { t } = useTranslation(['password', 'common']);
  const [mode, setMode] = useMode(MODES, 'generate');
  return (
    <ToolPage
      id="password"
      tabs={MODES.map((value) => ({ value, label: t(`tabs.${value}`) }))}
      tab={mode}
      onTab={setMode}
    >
      {mode === 'generate' ? <Generator /> : <Checker />}
    </ToolPage>
  );
}

function Generator() {
  const { t } = useTranslation(['password', 'common']);
  const toast = useToast();
  const [settings, setSettings] = useStored<Settings>('password.settings', DEFAULT_SETTINGS, isSettings);
  const [words, setWords] = useState<readonly string[] | null>(null);
  const [batch, setBatch] = useState<string[]>([]);
  // Hidden on every visit, so nobody nearby reads a password; copying works without showing it.
  const [visible, setVisible] = useState(false);
  const needsWords = settings.kind === 'words';

  useEffect(() => {
    if (needsWords && !words) void loadWords().then(setWords);
  }, [needsWords, words]);

  const refresh = useCallback(() => {
    if (needsWords && !words) return;
    setBatch(Array.from({ length: BATCH + 1 }, () => generate(settings, words ?? [])));
  }, [settings, words, needsWords]);
  useEffect(refresh, [refresh]);

  const update = (patch: Partial<Settings>) => setSettings((previous) => ({ ...previous, ...patch }));
  const pickKind = (kind: Kind) => update({ kind, length: LENGTH_LIMITS[kind].initial });
  const bits = Math.round(entropyBits(settings, words?.length ?? 7776));
  const level = levelFromBits(bits);
  const limits = LENGTH_LIMITS[settings.kind];
  const [password, ...more] = batch;
  const levelLabel = t(`levels.l${level}`);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
      <Card className="flex flex-col gap-3.5">
        <div className="flex items-stretch gap-2">
          <div className="relative min-w-0 flex-1">
            <output
              aria-live="polite"
              aria-label={t('generated')}
              className="block h-full min-h-16 rounded-[12px] bg-sf2 py-3.5 pr-14 pl-4 font-mono text-[22px] leading-[1.35] font-medium break-all"
            >
              <Secret value={password ?? ''} visible={visible} />
            </output>
            <VisibilityButton visible={visible} onChange={setVisible} className="absolute top-3 right-2" />
          </div>
          <IconButton
            icon="refresh"
            label={t('another')}
            onClick={refresh}
            className="h-auto w-14"
            iconSize={20}
          />
          <CopyButton value={password ?? ''} variant="primary" size="lg" className="h-auto px-4.5" />
        </div>
        <div className="flex items-center gap-3">
          <StrengthBar level={level} label={levelLabel} />
          <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-semibold', LEVEL_PILL[level])}>
            {levelLabel}
          </span>
          <span className="text-[13px] text-mu tabular-nums">{t('bits', { bits })}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            label={t('kind')}
            value={settings.kind}
            onChange={pickKind}
            options={(['chars', 'words', 'pin'] as const).map((value) => ({
              value,
              label: t(`kinds.${value}`),
            }))}
          />
          <div className="flex max-w-[460px] min-w-60 flex-1 items-center gap-3 text-[14px] text-tx2">
            <LengthInput
              value={settings.length}
              min={limits.min}
              max={limits.max}
              unit={t(`lengthUnit.${settings.kind}`)}
              label={t('length')}
              onChange={(length) => update({ length })}
            />
            <input
              type="range"
              min={limits.min}
              max={limits.max}
              value={settings.length}
              aria-label={t('length')}
              onChange={(event) => update({ length: Number(event.target.value) })}
              className="w-full"
            />
          </div>
        </div>
        {settings.kind === 'chars' && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {CHAR_SET_IDS.map((set) => (
              <Check
                key={set}
                label={t(`sets.${set}`)}
                checked={settings.sets[set]}
                onChange={(on) => {
                  const sets = { ...settings.sets, [set]: on };
                  if (CHAR_SET_IDS.some((id) => sets[id])) update({ sets });
                  else toast(t('keepOneSet'));
                }}
              />
            ))}
            <Check
              label={t('avoidLookAlikes')}
              checked={settings.avoidLookAlikes}
              onChange={(avoidLookAlikes) => update({ avoidLookAlikes })}
            />
          </div>
        )}
        {settings.kind === 'words' && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <label htmlFor="password-separator" className="flex items-center gap-2 text-[14px] text-tx2">
              {t('separator')}
              <Select
                id="password-separator"
                value={settings.separator}
                onChange={(event) => update({ separator: event.target.value as Settings['separator'] })}
                className="w-28"
              >
                {SEPARATORS.map(([value, key]) => (
                  <option key={key} value={value}>
                    {t(`separators.${key}`)}
                  </option>
                ))}
              </Select>
            </label>
            <Check
              label={t('capitalise')}
              checked={settings.capitalise}
              onChange={(capitalise) => update({ capitalise })}
            />
            <Check
              label={t('addNumber')}
              checked={settings.addNumber}
              onChange={(addNumber) => update({ addNumber })}
            />
            <span className="text-[13px] text-mu">{t('wordsSource')}</span>
          </div>
        )}
      </Card>
      <Card className="overflow-hidden p-0 sm:p-0">
        <CardHeader
          title={t('more')}
          className="mb-0 px-4 pt-3 pb-2"
          actions={
            <Button variant="ghost" size="sm" icon="refresh" iconSize={15} onClick={refresh}>
              {t('newBatch')}
            </Button>
          }
        />
        <ul className="m-0 list-none p-0">
          {more.map((value, index) => (
            // Clicking anywhere on the row copies, through the row's own copy button (keyboard reaches that button).
            // biome-ignore lint/a11y/useKeyWithClickEvents: mouse shortcut for the copy button in the row
            <li
              key={index}
              onClick={(event) => {
                const button = event.currentTarget.querySelector('button');
                if (button && !button.contains(event.target as Node)) button.click();
              }}
              className="flex min-h-11 cursor-pointer items-center gap-2 border-t border-bd py-0.5 pr-2 pl-4 hover:bg-sf2"
            >
              <span className="min-w-0 flex-1 truncate font-mono text-[14px]">
                <Secret value={value} visible={visible} />
              </span>
              <CopyButton
                value={value}
                variant="ghost"
                iconOnly
                label={visible ? t('copyCandidate', { value }) : t('copyHidden', { n: index + 1 })}
              />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** A password, or one dot per character so the layout stays put when it is shown. */
function Secret({ value, visible }: { value: string; visible: boolean }) {
  const { t } = useTranslation('password');
  if (visible || !value) return value;
  // The dots of a new password look like the old ones, so it fades in to show that it changed.
  return (
    <span key={value} className="animate-[appear_300ms_ease-out]">
      <span aria-hidden="true">{'•'.repeat(value.length)}</span>
      <span className="sr-only">{t('hidden')}</span>
    </span>
  );
}

function VisibilityButton({
  visible,
  onChange,
  className,
}: {
  visible: boolean;
  onChange: (visible: boolean) => void;
  className: string;
}) {
  const { t } = useTranslation('password');
  return (
    <IconButton
      icon={visible ? 'eyeOff' : 'eye'}
      variant="ghost"
      label={visible ? t('hide') : t('show')}
      onClick={() => onChange(!visible)}
      className={className}
    />
  );
}

function useDurationLabel() {
  const { t } = useTranslation('password');
  return (duration: Duration) =>
    duration.unit === 'instant' || duration.unit === 'centuries'
      ? t(`durations.${duration.unit}`)
      : t(`durations.${duration.unit}`, { count: duration.count });
}

function Checker() {
  const { t } = useTranslation(['password', 'common']);
  const [value, setValue] = useState('');
  const [visible, setVisible] = useState(false);
  const [check, setCheck] = useState<((password: string) => StrengthResult) | null>(null);
  const durationLabel = useDurationLabel();

  useEffect(() => {
    let live = true;
    void loadChecker().then((fn) => live && setCheck(() => fn));
    return () => {
      live = false;
    };
  }, []);

  const result = useMemo(() => (value && check ? check(value) : null), [value, check]);
  const length = Array.from(value).length;
  const tips: { icon: IconName; color: string; text: string }[] = [];
  if (result?.warning)
    tips.push({
      icon: 'alert',
      color: 'var(--bad)',
      text: t(`warnings.${result.warning}` as 'warnings.common'),
    });
  for (const key of result?.suggestions ?? []) {
    tips.push({ icon: 'alert', color: 'var(--warn)', text: t(`suggestions.${key}` as 'suggestions.l33t') });
  }
  if (value && length < 14) tips.push({ icon: 'alert', color: 'var(--warn)', text: t('tips.longer') });
  tips.push({ icon: 'check', color: 'var(--ok)', text: t('tips.manager') });

  const stats = [
    { label: t('online'), value: result ? durationLabel(humanDuration(result.onlineSeconds)) : '—' },
    { label: t('offline'), value: result ? durationLabel(humanDuration(result.offlineSeconds)) : '—' },
    { label: t('length'), value: t('lengthStat', { count: length }) },
  ];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
      <Card className="flex flex-col gap-3.5">
        <label htmlFor="password-check" className="text-[15px] font-bold">
          {t('toCheck')}
        </label>
        <div className="relative">
          <Input
            id="password-check"
            type={visible ? 'text' : 'password'}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="h-14 pr-14 font-mono text-[20px]"
          />
          <VisibilityButton visible={visible} onChange={setVisible} className="absolute top-2 right-2" />
        </div>
        <div className="flex items-center gap-3">
          <StrengthBar level={result?.level ?? null} label={result ? t(`levels.l${result.level}`) : '—'} />
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[12px] font-semibold',
              result ? LEVEL_PILL[result.level] : 'bg-sf2 text-mu',
            )}
          >
            {result ? t(`levels.l${result.level}`) : '—'}
          </span>
        </div>
        <dl className="m-0 grid grid-cols-3 gap-px overflow-hidden rounded-[12px] border border-bd bg-bd max-sm:grid-cols-1">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col gap-0.5 bg-sf px-3.5 py-2.5">
              <dt className="text-[13px] text-mu">{stat.label}</dt>
              <dd className="m-0 font-head text-[18px] font-bold">{stat.value}</dd>
            </div>
          ))}
        </dl>
        <p className="m-0 flex items-center gap-1.5 text-[13px] text-mu">
          <Icon name="lock" size={14} />
          {check ? t('checkNote') : t('loading')}
        </p>
      </Card>
      <Card>
        <CardHeader title={t('stronger')} />
        {!value && <p className="m-0 pb-2 text-[14px] text-mu">{t('typeToCheck')}</p>}
        <ul className="m-0 list-none p-0">
          {tips.map((tip) => (
            <li
              key={tip.text}
              className="flex items-start gap-2.5 border-t border-bd py-2 text-[14px] leading-normal text-tx2"
            >
              <span className="mt-0.5" style={{ color: tip.color }}>
                <Icon name={tip.icon} size={16} />
              </span>
              <span>{tip.text}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** Typed length: free typing, applied (and kept within limits) on Enter or when leaving the field. */
function LengthInput({
  value,
  min,
  max,
  unit,
  label,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  unit: string;
  label: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const number = Number.parseInt(draft, 10);
    if (Number.isFinite(number)) onChange(Math.min(max, Math.max(min, number)));
    setDraft(null);
  };
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <span>{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft ?? value}
        aria-label={label}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
        className="h-9 w-[64px] rounded-[8px] border border-bd2 bg-sf px-2 text-center font-mono text-[14px] text-tx tabular-nums"
      />
      {unit && <span>{unit}</span>}
    </span>
  );
}
