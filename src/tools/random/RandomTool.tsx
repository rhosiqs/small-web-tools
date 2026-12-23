import { type DragEvent, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Button, IconButton } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { Check, Select, Textarea } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { randomInt, shuffle } from '@/lib/random';
import { useMode } from '@/lib/useMode';
import { useStored, useStoredText } from '@/lib/useStored';
import { parseEntries, rotationFor, sortEntries, splitIntoGroups } from './entries';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import {
  columnEntries,
  guessColumn,
  hasTitleRow,
  IMPORT_ACCEPT,
  ImportError,
  readTable,
  type Table,
} from './importList';
import { WinnerDialog } from './WinnerDialog';

registerStrings('random', en, zh);

const MODES = ['wheel', 'shuffle'] as const;
const SPIN_MS = 3200;
const LIGHT = ['#FFD9C2', '#CFE0FF', '#FFE7A3', '#BDEBDF', '#CFEBC2', '#E4D7FF', '#FCD3E6', '#E3E0D8'];
const DARK = ['#C2410C', '#1D4ED8', '#835400', '#0F6E66', '#2F6F1F', '#7C3AED', '#BE185D', '#4A4740'];

function useDark() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(document.documentElement.classList.contains('dark')));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

/** Most slices the wheel draws; see the Wheel component. */
const MAX_SLICES = 240;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const SAMPLE = 'Amy\nBen\nChloe\nDiego\nElla\nFarah\nGeorge\nGrace';
const LEGACY_SAMPLE = 'Amy\nBen\n陳小華\nDiego\nElla\nFarah\n林志明\nGrace';

/** The last imported file, kept so its column can be changed until the list is edited. */
interface Imported {
  name: string;
  table: Table;
  column: number;
  titled: boolean;
  text: string;
}
const importedText = (table: Table, column: number, titled: boolean) =>
  columnEntries(table, column, titled).join('\n');

export function RandomTool() {
  const { t, i18n } = useTranslation(['random', 'common']);
  const toast = useToast();
  const [mode, setMode] = useMode(MODES, 'wheel');
  const [text, setText] = useStoredText('random.entries', LEGACY_SAMPLE);
  const [imported, setImported] = useState<Imported | null>(null);
  const [problem, setProblem] = useState<ImportError['reason'] | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // An empty list shows greyed example names (also the placeholder); nothing can be drawn from them.
  const isSample = text.trim() === '';
  const entries = useMemo(() => parseEntries(isSample ? SAMPLE : text), [text, isSample]);

  const edit = (next: string) => {
    setProblem(null);
    setText(next);
  };
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const table = await readTable(file);
      const titled = hasTitleRow(table);
      const column = guessColumn(table, titled);
      const next = importedText(table, column, titled);
      edit(next);
      setImported({ name: file.name, table, column, titled, text: next });
      if (!isSample && next !== text) toast(t('import.replaced', { name: file.name }), () => edit(text));
    } catch (error) {
      setProblem(error instanceof ImportError ? error.reason : 'unreadable');
    }
  };
  const reimport = (patch: Partial<Pick<Imported, 'column' | 'titled'>>) => {
    if (!imported) return;
    const next = { ...imported, ...patch };
    next.text = importedText(next.table, next.column, next.titled);
    setImported(next);
    edit(next.text);
  };
  // Once the list is edited, sorted or drawn from, changing the column would throw that away.
  const source = imported?.text === text && imported.table.length > 1 ? imported : null;
  const adjustable = source && (source.titled || source.table[0]!.length > 1);

  const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files');
  const drop = {
    onDragOver: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(false);
      void importFile(event.dataTransfer.files[0]);
    },
  };

  return (
    <ToolPage
      id="random"
      tabs={MODES.map((value) => ({ value, label: t(`tabs.${value}`) }))}
      tab={mode}
      onTab={setMode}
    >
      <div className="grid items-stretch gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Card
          className={cn('flex flex-col gap-2', dragging && 'border-ac shadow-[0_0_0_3px_var(--acs)]')}
          {...drop}
        >
          <CardHeader
            as="label"
            htmlFor="random-entries"
            title={t('entries', { count: entries.length })}
            className="mb-0"
            actions={
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  title={t('import.types')}
                  onClick={() => fileInput.current?.click()}
                  className="px-2"
                >
                  {t('import.button')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => edit(sortEntries(entries, i18n.language).join('\n'))}
                  disabled={isSample || entries.length < 2}
                  whyDisabled={isSample ? t('common:blocked.typeFirst') : t('common:blocked.needTwo')}
                  className="px-2"
                >
                  {t('sort')}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => edit('')} disabled={!text} className="px-2">
                  {t('common:actions.clear')}
                </Button>
              </>
            }
          />
          <input
            ref={fileInput}
            type="file"
            accept={IMPORT_ACCEPT}
            hidden
            onChange={(event) => {
              void importFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          {source && adjustable && (
            <div className="flex flex-col gap-1.5 rounded-[10px] bg-sf2 p-2 pl-3">
              <div className="flex items-center gap-2 text-[13px] text-tx2">
                <Icon name="file" size={15} />
                <span className="min-w-0 flex-1 truncate" title={source.name}>
                  {source.name}
                </span>
                <IconButton
                  icon="x"
                  variant="ghost"
                  size="sm"
                  iconSize={14}
                  label={t('common:actions.dismiss')}
                  onClick={() => setImported(null)}
                  className="-my-1 size-7"
                />
              </div>
              {source.table[0]!.length > 1 && (
                <Select
                  aria-label={t('import.column')}
                  value={source.column}
                  onChange={(event) => reimport({ column: Number(event.target.value) })}
                >
                  {source.table[0]!.map((cell, column) => (
                    <option key={column} value={column}>
                      {source.titled && cell
                        ? cell
                        : t('import.columnOption', {
                            n: column + 1,
                            sample: columnEntries(source.table, column, source.titled)[0] ?? '',
                          })}
                    </option>
                  ))}
                </Select>
              )}
              <Check
                label={t('import.titled')}
                checked={source.titled}
                onChange={(titled) => reimport({ titled })}
              />
            </div>
          )}
          <Textarea
            id="random-entries"
            value={text}
            onChange={(event) => edit(event.target.value)}
            placeholder={SAMPLE}
            className="min-h-60 flex-1 bg-bg lg:min-h-[300px]"
          />
          {problem ? (
            <p role="alert" className="m-0 flex items-start gap-1.5 text-[13px] text-bad">
              <Icon name="alert" size={14} className="mt-0.5" />
              {t(`import.errors.${problem}`)}
            </p>
          ) : (
            <p className="m-0 text-[13px] text-mu">{t('hint')}</p>
          )}
          <div className="border-t border-bd pt-2 text-[13px] text-mu">
            <h2 className="m-0 mb-0.5 text-[13px] font-semibold text-tx">{t('import.formats')}</h2>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-0.5">
              {(['list', 'table'] as const).map((kind) => (
                <Fragment key={kind}>
                  <dt className="text-tx2">{t(`import.layout.${kind}.files`)}</dt>
                  <dd className="m-0">{t(`import.layout.${kind}.rule`)}</dd>
                </Fragment>
              ))}
            </dl>
          </div>
        </Card>
        {mode === 'wheel' ? (
          <Wheel
            entries={entries}
            sample={isSample}
            onRemove={(name) =>
              setText((previous) => {
                const list = parseEntries(previous);
                // The list can change while the wheel turns, for example by importing another file.
                const index = list.indexOf(name);
                return index < 0 ? previous : list.toSpliced(index, 1).join('\n');
              })
            }
          />
        ) : (
          <Shuffler entries={entries} sample={isSample} />
        )}
      </div>
    </ToolPage>
  );
}

function Wheel({
  entries,
  sample,
  onRemove,
}: {
  entries: string[];
  sample: boolean;
  onRemove: (name: string) => void;
}) {
  const { t } = useTranslation(['random', 'common']);
  const dark = useDark();
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  // The list and slice of the current spin. It stays drawn until the popup closes, so the pointer
  // keeps showing the picked slice even when the entry has already left the list.
  const [round, setRound] = useState<{ entries: string[]; index: number; removed: boolean } | null>(null);
  const spinButton = useRef<HTMLButtonElement>(null);
  const [winner, setWinner] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [removeWinner, setRemoveWinner] = useStored(
    'random.removeWinner',
    false,
    (v): v is boolean => typeof v === 'boolean',
  );
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const n = entries.length;
  const palette = dark ? DARK : LIGHT;
  const shown = round?.entries ?? entries;
  const showLabels = shown.length <= 40;

  const spin = () => {
    if (n < 2 || round) return;
    const index = randomInt(n);
    const name = entries[index]!;
    const instant = reducedMotion();
    setRotation((current) => rotationFor(current, index, n, instant ? 0 : 6));
    setRound({ entries, index, removed: removeWinner });
    setSpinning(true);
    setWinner(null);
    timer.current = window.setTimeout(
      () => {
        setSpinning(false);
        setWinner(name);
        setHistory((previous) => [name, ...previous].slice(0, 12));
        if (removeWinner) onRemove(name);
      },
      instant ? 0 : SPIN_MS,
    );
  };

  // Past MAX_SLICES the slices are thinner than a pixel, and thousands of animated paths freeze
  // the page, so the wheel draws equal colour bands. The winner is still picked from all entries.
  const slices = shown.length > MAX_SLICES ? Array.from({ length: MAX_SLICES }, () => '') : shown;
  const drawn = slices.length;
  const onSlice = dark ? '#fff' : '#1C1B18';
  const segments = slices.map((label, i) => {
    const a0 = (i / drawn) * 2 * Math.PI - Math.PI / 2;
    const a1 = ((i + 1) / drawn) * 2 * Math.PI - Math.PI / 2;
    const mid = (a0 + a1) / 2;
    const r = 104;
    const big = a1 - a0 > Math.PI ? 1 : 0;
    const d =
      drawn === 1
        ? 'M0,-104A104,104 0 1 1 -0.01,-104Z'
        : `M0,0L${(r * Math.cos(a0)).toFixed(2)},${(r * Math.sin(a0)).toFixed(2)}A${r},${r} 0 ${big} 1 ${(r * Math.cos(a1)).toFixed(2)},${(r * Math.sin(a1)).toFixed(2)}Z`;
    const deg = ((mid * 180) / Math.PI + 360) % 360;
    const flip = deg > 90 && deg < 270;
    return {
      key: `${i}-${label}`,
      d,
      fill: palette[i % palette.length],
      tx: (62 * Math.cos(mid)).toFixed(2),
      ty: (62 * Math.sin(mid)).toFixed(2),
      angle: (flip ? deg + 180 : deg).toFixed(1),
      label: Array.from(label).length > 10 ? `${Array.from(label).slice(0, 9).join('')}…` : label,
    };
  });

  return (
    <Card className="grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
      <div className="relative mx-auto aspect-square w-full max-w-[440px]">
        <svg
          viewBox="-110 -116 220 226"
          role="img"
          aria-label={t('wheel', { count: shown.length })}
          className={cn('size-full overflow-visible', sample && 'opacity-40')}
        >
          <g
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(.17,.67,.12,1)` : 'none',
            }}
          >
            {drawn === 0 && <circle r={104} fill="var(--sf2)" />}
            {segments.map((segment) => (
              <g key={segment.key}>
                <path d={segment.d} fill={segment.fill} stroke="var(--sf)" strokeWidth="1.5" />
                {showLabels && (
                  <text
                    x={segment.tx}
                    y={segment.ty}
                    transform={`rotate(${segment.angle} ${segment.tx} ${segment.ty})`}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={drawn > 16 ? 7 : 9.5}
                    fontWeight="600"
                    fill={onSlice}
                  >
                    {segment.label}
                  </text>
                )}
              </g>
            ))}
          </g>
          <circle r={14} fill="var(--sf)" stroke="var(--bd2)" strokeWidth="1.5" />
          <path d="M-7,-115L7,-115L0,-103Z" fill="var(--tx)" />
        </svg>
      </div>
      <div className="flex flex-col gap-3">
        <Button
          ref={spinButton}
          variant="accent"
          size="lg"
          icon="wheel"
          onClick={spin}
          disabled={sample || n < 2 || spinning}
          whyDisabled={
            spinning ? undefined : sample ? t('common:blocked.typeFirst') : t('common:blocked.needTwo')
          }
          className="h-[52px] text-[16px]"
        >
          {spinning ? t('spinning') : t('spin')}
        </Button>
        <div className="rounded-[12px] bg-acs px-4 py-3" aria-live="polite">
          <div className="text-[12px] text-tx2">{t('result')}</div>
          <div
            className={cn(
              'font-head font-extrabold break-words',
              winner ? 'text-[26px]' : 'text-[15px] text-mu',
            )}
          >
            {winner ?? (n < 2 ? t('needTwo') : spinning ? '…' : t('resultEmpty'))}
          </div>
        </div>
        <Check label={t('removeWinner')} checked={removeWinner} onChange={setRemoveWinner} />
        {history.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[13px] text-mu">
              {t('history')}
              <button
                type="button"
                className="cursor-pointer text-[13px] text-mu underline hover:text-tx"
                onClick={() => setHistory([])}
              >
                {t('clearHistory')}
              </button>
            </div>
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {history.map((name, index) => (
                <li key={index} className="rounded-full bg-sf2 px-2.5 py-0.5 text-[12px] font-medium">
                  {name}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {round && winner !== null && (
        <WinnerDialog
          name={winner}
          strip={{
            background: palette[Math.floor((round.index / round.entries.length) * drawn) % palette.length],
            color: onSlice,
          }}
          onRemove={round.removed ? undefined : () => onRemove(winner)}
          onClose={() => {
            setRound(null);
            // The button was disabled during the spin, so the browser cannot return the focus itself.
            spinButton.current?.focus();
          }}
        />
      )}
    </Card>
  );
}

function Shuffler({ entries, sample }: { entries: string[]; sample: boolean }) {
  const { t } = useTranslation(['random', 'common']);
  const [groupCount, setGroupCount] = useStored(
    'random.groups',
    1,
    (v): v is number => typeof v === 'number' && v >= 1 && v <= 10,
  );
  const [order, setOrder] = useState<string[]>(() => shuffle(entries));
  const key = entries.join('\n');
  // biome-ignore lint/correctness/useExhaustiveDependencies: reshuffle whenever the entry list itself changes
  useEffect(() => setOrder(shuffle(entries)), [key]);

  const groups = splitIntoGroups(order, groupCount);
  const asText = groups
    .map((items, g) =>
      [
        groupCount === 1 ? t('order') : t('group', { n: g + 1 }),
        ...items.map((item, i) => `${i + 1}. ${item}`),
      ].join('\n'),
    )
    .join('\n\n');

  return (
    <Card className="flex flex-col gap-3.5 self-start">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="random-groups" className="flex items-center gap-2 text-[14px] text-tx2">
          {t('splitInto')}
          <Select
            id="random-groups"
            value={groupCount}
            onChange={(event) => setGroupCount(Number(event.target.value))}
            className="w-36"
          >
            <option value={1}>{t('justShuffle')}</option>
            {[2, 3, 4, 5, 6, 8, 10].map((count) => (
              <option key={count} value={count}>
                {t('groupsOption', { count })}
              </option>
            ))}
          </Select>
        </label>
        <div className="ml-auto flex gap-2">
          <Button
            variant="accent"
            icon="shuffle"
            onClick={() => setOrder(shuffle(entries))}
            disabled={sample || entries.length < 2}
            whyDisabled={sample ? t('common:blocked.typeFirst') : t('common:blocked.needTwo')}
          >
            {t('shuffleAgain')}
          </Button>
          <CopyButton value={asText} size="md" variant="secondary" disabled={sample || !entries.length} />
        </div>
      </div>
      {entries.length === 0 ? (
        <p className="m-0 rounded-[12px] border-[1.5px] border-dashed border-bd2 p-5 text-[14px] text-mu">
          {t('emptyShuffle')}
        </p>
      ) : (
        <div
          className={cn(
            'grid gap-px overflow-hidden rounded-[12px] border border-bd bg-bd',
            sample && 'text-mu',
          )}
          style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${groupCount === 1 ? 240 : 160}px, 1fr))` }}
          aria-live="polite"
        >
          {groups.map((items, g) => (
            <section key={g} className="bg-sf">
              <h2 className="m-0 border-b border-bd bg-sf2 px-3.5 py-2 text-[13px] font-semibold">
                {groupCount === 1 ? t('order') : t('group', { n: g + 1 })}
              </h2>
              <ol className="m-0 list-none p-0">
                {items.map((item, i) => (
                  <li
                    key={`${item}-${i}`}
                    className="flex min-h-10 items-center gap-3 border-b border-bd px-3.5 last:border-b-0"
                  >
                    <span className="w-6 text-right font-mono text-[13px] text-mu tabular-nums">{i + 1}</span>
                    <span className="min-w-0 truncate text-[15px]">{item}</span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </Card>
  );
}
