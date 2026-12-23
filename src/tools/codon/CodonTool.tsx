import { useNavigate, useSearch } from '@tanstack/react-router';
import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { useStored } from '@/lib/useStored';
import {
  AMINOS,
  type Amino,
  CUSTOM_COLORS,
  type CustomColor,
  type CustomGroup,
  type GroupId,
  groupOf,
  isCustomGroupList,
} from './aminoAcids';
import { Fischer } from './Fischer';
import { type AminoCode, aminoFor, BASES_RNA, codonsFor, ONE_LETTER, STOP_NAMES } from './geneticCode';
import en from './i18n/en';
import zh from './i18n/zh-TW';

registerStrings('codon', en, zh);

const STANDARD: readonly GroupId[] = ['hyd', 'pol', 'bas', 'aci', 'stop'];
const CUSTOM_HUE: Record<CustomColor, string> = {
  violet: '#8b5cf6',
  teal: '#0d9488',
  rose: '#e11d48',
  lime: '#65a30d',
  sky: '#0284c7',
};
const EMPTY_GROUPS: CustomGroup[] = [];

type Filter = 'all' | GroupId | `c:${string}`;

const groupColors = (group: GroupId) => ({ bg: `var(--grp-${group}-bg)`, fg: `var(--grp-${group}-fg)` });
const customColors = (color: CustomColor) => ({
  bg: `color-mix(in oklab, ${CUSTOM_HUE[color]} 20%, var(--sf))`,
  fg: `color-mix(in oklab, ${CUSTOM_HUE[color]} 75%, var(--tx))`,
});
const baseColor = (base: string) => `var(--codon-${base.toLowerCase()})`;

function codonFromSearch(value: unknown): string | undefined {
  return typeof value === 'string' && /^[UCAG]{1,3}$/.test(value) ? value : undefined;
}

function useTyped() {
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const navigate = useNavigate();
  const typed = codonFromSearch(search.codon) ?? '';
  const setTyped = useCallback(
    (next: string) => {
      void navigate({
        to: '.',
        search: (previous: Record<string, unknown>) => ({ ...previous, codon: next || undefined }),
        replace: true,
      } as never);
    },
    [navigate],
  );
  return [typed, setTyped] as const;
}

export function CodonTool() {
  const { t, i18n } = useTranslation(['codon', 'common']);
  const cjk = i18n.language.startsWith('zh');
  const [typed, setTyped] = useTyped();
  const [filter, setFilter] = useState<Filter>('all');
  const [groups, setGroups] = useStored<CustomGroup[]>('codon.groups', EMPTY_GROUPS, isCustomGroupList);
  const [editing, setEditing] = useState(false);

  const press = useCallback(
    (base: string) => setTyped((typed.length >= 3 ? '' : typed) + base),
    [typed, setTyped],
  );
  const back = useCallback(() => setTyped(typed.slice(0, -1)), [typed, setTyped]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], dialog')) return;
      const key = event.key.toUpperCase();
      if ('UCAGT'.includes(key) && key.length === 1) {
        event.preventDefault();
        press(key === 'T' ? 'U' : key);
      } else if (event.key === 'Backspace' && typed) {
        event.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, back, typed]);

  const selected = typed.length === 3 ? typed : null;
  const selectedAmino = selected ? aminoFor(selected) : undefined;
  const activeCustom = filter.startsWith('c:')
    ? groups.find((group) => `c:${group.id}` === filter)
    : undefined;

  const inFilter = (amino: AminoCode) => {
    if (filter === 'all') return true;
    if (activeCustom) return amino !== 'Stop' && activeCustom.aminos.includes(amino);
    return groupOf(amino) === filter;
  };
  const dimmed = (amino: AminoCode) =>
    !inFilter(amino) || (selectedAmino !== undefined && amino !== selectedAmino);
  const aminoLabelColor = (amino: AminoCode) => {
    if (activeCustom && inFilter(amino)) return customColors(activeCustom.color).fg;
    return amino === 'Stop' ? 'var(--tx)' : groupColors(groupOf(amino)).fg;
  };

  const saveGroup = (group: Omit<CustomGroup, 'id'>) => {
    const id = Date.now().toString(36);
    setGroups((previous) => [...previous, { ...group, id }]);
    setFilter(`c:${id}`);
    setEditing(false);
  };
  const removeGroup = (id: string) => {
    setGroups((previous) => previous.filter((group) => group.id !== id));
    setFilter('all');
  };

  const chip = (on: boolean) =>
    cn(
      'flex h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13.5px] font-medium whitespace-nowrap lg:h-8 lg:px-2.5 lg:text-[13px]',
      on ? 'border-pr bg-pr text-prf' : 'border-bd2 bg-sf text-tx hover:bg-sf2',
    );
  const cell = 'shadow-[0_0_0_0.5px_var(--bd)]';

  return (
    <ToolPage id="codon" fill>
      <div className="grid items-start gap-4 lg:min-h-[362px] lg:grow lg:basis-0 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[minmax(0,1fr)] lg:items-stretch lg:gap-3">
        <Card className="relative flex min-w-0 flex-col gap-3 sm:p-4 lg:gap-2 lg:p-3">
          {/* biome-ignore lint/a11y/useSemanticElements: labelled chip group */}
          <div
            role="group"
            aria-label={t('highlight')}
            className="flex flex-wrap items-center gap-2 lg:gap-1.5"
          >
            <span className="mr-1 text-[14px] font-medium">{t('highlight')}</span>
            <button
              type="button"
              aria-pressed={filter === 'all'}
              onClick={() => setFilter('all')}
              className={chip(filter === 'all')}
            >
              <span className="size-2.5 rounded-[3px] bg-bd2" />
              {t('all')}
            </button>
            {STANDARD.map((group) => (
              <button
                key={group}
                type="button"
                aria-pressed={filter === group}
                onClick={() => setFilter(group)}
                className={chip(filter === group)}
              >
                <span
                  className="size-2.5 rounded-[3px]"
                  style={{ background: group === 'stop' ? 'var(--grp-stop-bg)' : groupColors(group).fg }}
                />
                {t(`groups.${group}`)}
              </button>
            ))}
            {groups.map((group) => {
              const on = filter === `c:${group.id}`;
              return (
                <span key={group.id} className="flex items-center">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFilter(`c:${group.id}`)}
                    className={cn(chip(on), on && 'rounded-r-none pr-2')}
                  >
                    <span
                      className="size-2.5 rounded-[3px]"
                      style={{ background: CUSTOM_HUE[group.color] }}
                    />
                    {group.name}
                  </button>
                  {on && (
                    <button
                      type="button"
                      aria-label={t('custom.remove', { name: group.name })}
                      title={t('custom.remove', { name: group.name })}
                      onClick={() => removeGroup(group.id)}
                      className="flex h-[34px] cursor-pointer items-center rounded-r-full border border-l-0 lg:h-8 border-pr bg-pr pr-2.5 pl-1 text-prf opacity-80 hover:opacity-100"
                    >
                      <Icon name="x" size={14} />
                    </button>
                  )}
                </span>
              );
            })}
            <button
              type="button"
              aria-expanded={editing}
              onClick={() => setEditing((open) => !open)}
              className="flex h-[34px] cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-bd2 px-3 text-[13.5px] font-medium text-tx2 hover:bg-sf2 lg:h-8 lg:px-2.5 lg:text-[13px]"
            >
              <Icon name="plus" size={14} />
              {t('custom.add')}
            </button>
          </div>
          {editing && <GroupEditor onSave={saveGroup} onCancel={() => setEditing(false)} />}

          {/* On desktop the 19 rows share the height that is left, and the type grows with them. */}
          <div className="overflow-x-auto lg:@container-[size] lg:min-h-0 lg:grow lg:basis-0 lg:overflow-visible">
            <section
              aria-label={t('table')}
              className="grid min-w-[660px] grid-cols-[26px_42px_repeat(4,minmax(0,1.15fr)_minmax(0,1fr))_30px_26px] auto-rows-[30px] overflow-hidden rounded-[14px] border border-bd bg-sf font-mono text-[14px] lg:h-full lg:min-w-0 lg:auto-rows-[minmax(0,1fr)] lg:text-[clamp(12px,min(2.5cqh,2.3cqw),19px)]"
            >
              <div
                className="flex items-center justify-center font-sans text-[11px] font-bold tracking-[.12em] text-(--cat-bio-fg) uppercase"
                style={{ gridRow: 1, gridColumn: '3 / span 8' }}
              >
                {t('axis.second')}
              </div>
              <div
                className={cn(
                  'flex items-center justify-center font-sans text-[11px] font-bold tracking-[.12em] text-(--cat-bio-fg) uppercase [writing-mode:vertical-rl]',
                  !cjk && 'rotate-180',
                )}
                style={{ gridRow: '3 / span 16', gridColumn: 1 }}
              >
                {t('axis.first')}
              </div>
              <div
                className="flex items-center justify-center font-sans text-[11px] font-bold tracking-[.12em] text-(--cat-bio-fg) uppercase [writing-mode:vertical-rl]"
                style={{ gridRow: '3 / span 16', gridColumn: 12 }}
              >
                {t('axis.third')}
              </div>
              {BASES_RNA.flatMap((second, j) =>
                [2, 19].map((row) => (
                  <div
                    key={`h${row}${second}`}
                    aria-hidden="true"
                    className={cn(
                      'flex items-center justify-center bg-sf2 text-[1.2em] leading-none font-semibold',
                      cell,
                    )}
                    style={{ gridRow: row, gridColumn: `${3 + j * 2} / span 2`, color: baseColor(second) }}
                  >
                    {second}
                  </div>
                )),
              )}
              {BASES_RNA.map((first, i) => (
                <div
                  key={`f${first}`}
                  aria-hidden="true"
                  className={cn('flex items-center justify-center text-[1.3em] font-semibold', cell)}
                  style={{
                    gridRow: `${3 + i * 4} / span 4`,
                    gridColumn: 2,
                    color: baseColor(first),
                    background: `var(--codon-${first.toLowerCase()}-tint)`,
                  }}
                >
                  {first}
                </div>
              ))}
              {BASES_RNA.flatMap((_, i) =>
                BASES_RNA.map((third, k) => (
                  <div
                    key={`t${i}${third}`}
                    aria-hidden="true"
                    className={cn(
                      'flex items-center justify-center text-[.93em] leading-none font-semibold',
                      cell,
                    )}
                    style={{ gridRow: 3 + i * 4 + k, gridColumn: 11, color: baseColor(third) }}
                  >
                    {third}
                  </div>
                )),
              )}
              {BASES_RNA.flatMap((first, i) =>
                BASES_RNA.flatMap((second, j) => {
                  const out = [];
                  let runStart = 0;
                  for (let k = 0; k < 4; k += 1) {
                    const codon = first + second + BASES_RNA[k];
                    const amino = aminoFor(codon)!;
                    const isSelected = codon === selected;
                    const synonym = selectedAmino !== undefined && amino === selectedAmino;
                    out.push(
                      <div
                        key={codon}
                        className={cn(
                          'px-1 py-0.5 transition-opacity lg:py-px',
                          cell,
                          dimmed(amino) && 'opacity-30',
                        )}
                        style={{ gridRow: 3 + i * 4 + k, gridColumn: 3 + j * 2 }}
                      >
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          aria-label={t('codonAria', { codon, amino: t(`aminos.${amino}`) })}
                          onClick={() => setTyped(isSelected ? '' : codon)}
                          className={cn(
                            'flex size-full cursor-pointer items-center justify-center rounded-full leading-none tracking-[.04em]',
                            isSelected ? 'bg-ac text-acf' : 'text-tx hover:bg-sf2',
                            synonym ? 'font-bold' : 'font-medium',
                          )}
                        >
                          {codon}
                        </button>
                      </div>,
                    );
                    const next = k < 3 ? aminoFor(first + second + BASES_RNA[k + 1]) : undefined;
                    if (next !== amino) {
                      // Captured now: runStart changes before the click handler runs.
                      const runFirst = first + second + BASES_RNA[runStart];
                      out.push(
                        <div
                          key={`${codon}-aa`}
                          className={cn(
                            'px-0.5 py-0.5 transition-opacity lg:py-px',
                            cell,
                            dimmed(amino) && 'opacity-30',
                          )}
                          style={{
                            gridRow: `${3 + i * 4 + runStart} / span ${k - runStart + 1}`,
                            gridColumn: 4 + j * 2,
                          }}
                        >
                          <button
                            type="button"
                            aria-pressed={amino === selectedAmino}
                            aria-label={t('aminoAria', {
                              short: amino === 'Stop' ? t('groups.stop') : amino,
                              amino: t(`aminos.${amino}`),
                            })}
                            onClick={() => setTyped(amino === selectedAmino ? '' : runFirst)}
                            className={cn(
                              'flex size-full cursor-pointer items-center justify-center rounded-[8px] font-sans font-semibold whitespace-nowrap hover:bg-sf2',
                              amino === selectedAmino && 'bg-acs ring-1 ring-ac',
                            )}
                            style={{ color: aminoLabelColor(amino) }}
                          >
                            {amino === 'Stop' ? `■ ${t('groups.stop')}` : amino}
                            {amino === 'Met' && ' ★'}
                          </button>
                        </div>,
                      );
                      runStart = k + 1;
                    }
                  }
                  return out;
                }),
              )}
            </section>
          </div>
        </Card>

        <aside className="flex min-w-0 flex-col gap-4 lg:@container-[size] lg:gap-3">
          <Card className="flex flex-col gap-3.5 lg:gap-2 lg:p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 className="m-0 font-head text-[18px] font-bold lg:text-[16px]">{t('lookup')}</h2>
              <p className="m-0 text-[13px] text-mu">{t('keyHint')}</p>
            </div>
            <div className="flex gap-3.5 max-lg:flex-col lg:gap-2.5">
              <div className="flex gap-2.5 lg:gap-1" aria-live="polite">
                {[0, 1, 2].map((position) => (
                  <div
                    key={position}
                    role="img"
                    aria-label={t('slotAria', {
                      position: t(`slots.p${position as 0 | 1 | 2}`),
                      value: typed[position] ?? t('slotEmpty'),
                    })}
                    className={cn(
                      'flex h-16 flex-1 flex-col items-center justify-center rounded-[14px] border-2 bg-bg lg:h-12 lg:w-[42px] lg:flex-none lg:rounded-[10px]',
                      position === typed.length ? 'border-ac' : 'border-bd2',
                    )}
                  >
                    <span className="font-mono text-[28px] leading-none font-semibold lg:text-[20px]">
                      {typed[position] ?? '·'}
                    </span>
                    <span className="mt-1 text-[11px] font-medium text-mu lg:mt-0.5 lg:leading-none">
                      {t(`slots.p${position as 0 | 1 | 2}`)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="grid flex-1 grid-cols-5 gap-2 lg:gap-1">
                {BASES_RNA.map((base) => (
                  <button
                    key={base}
                    type="button"
                    onClick={() => press(base)}
                    className="h-11 cursor-pointer rounded-[12px] border border-bd2 bg-sf font-mono text-[18px] font-semibold hover:bg-sf2 lg:h-12 lg:rounded-[10px]"
                  >
                    {base}
                  </button>
                ))}
                <IconButton
                  icon="back"
                  label={t('deleteLast')}
                  onClick={back}
                  disabled={!typed}
                  className="h-11 w-auto rounded-[12px] bg-sf2 lg:h-12 lg:rounded-[10px]"
                />
              </div>
            </div>
          </Card>
          <Card className="flex flex-col gap-3 lg:min-h-0 lg:grow lg:p-3 low:gap-2">
            {selected && selectedAmino ? (
              <AminoDetails codon={selected} amino={selectedAmino} />
            ) : (
              <p className="m-0 text-[14px] text-mu">{t('empty')}</p>
            )}
            <p className="m-0 mt-auto border-t border-bd pt-2 text-[12.5px] leading-[1.4] text-mu">
              {t('footnote')}
            </p>
          </Card>
        </aside>
      </div>
    </ToolPage>
  );
}

/**
 * The selected codon. Normally stacked: name, structure beside its side chain, synonymous codons.
 * In a low panel the structure takes the whole left column instead. Sizes follow the panel height
 * (`--u` is the length of one drawing unit), so the longest side chain still fits.
 */
function AminoDetails({ codon, amino }: { codon: string; amino: AminoCode }) {
  const { t } = useTranslation(['codon', 'common']);
  const group = groupOf(amino);
  const colors = groupColors(group);
  const synonyms = codonsFor(amino);
  const stop = amino === 'Stop';
  const stopName = STOP_NAMES[codon];
  const name = stop && stopName ? t('stopTitle', { name: t(`stopNames.${stopName}`) }) : t(`aminos.${amino}`);
  const tile: CSSProperties = { background: colors.bg, color: colors.fg };
  return (
    <div
      className={cn(
        'grid gap-y-3 lg:gap-y-2.5 low:gap-y-1.5',
        stop
          ? 'grid-cols-1'
          : 'grid-cols-[auto_minmax(0,1fr)] [--u:0.8px] lg:[--u:clamp(.66px,(100cqh_-_340px)/246,1.3px)] low:[--u:clamp(.62px,(100cqh_-_198px)/246,.8px)]',
      )}
      aria-live="polite"
    >
      <div
        className={cn(
          'flex items-center gap-3.5 low:gap-2.5',
          !stop && 'col-span-2 low:col-span-1 low:col-start-2',
        )}
      >
        <div
          className="flex size-16 shrink-0 items-center justify-center rounded-[16px] font-head text-[30px] font-extrabold lg:size-14 lg:text-[26px] low:size-11 low:rounded-[12px] low:text-[22px]"
          style={tile}
        >
          {stop ? '■' : ONE_LETTER[amino]}
        </div>
        <div className="min-w-0">
          <h2 className="m-0 font-head text-[22px] leading-tight font-extrabold low:text-[18px]">{name}</h2>
          <p className="m-0 text-[14px] text-mu low:text-[12.5px]">
            <span className="font-mono text-tx">{codon}</span> · {amino} · {t(`groups.${group}`)}
          </p>
        </div>
      </div>
      {!stop && (
        <>
          <div className="col-start-1 flex items-center justify-center rounded-l-[14px] bg-sf2 p-3 low:row-span-4 low:row-start-1 low:mr-3 low:rounded-[12px] low:p-1.5">
            <Fischer amino={amino as Amino} label={t('fischer', { name: t(`aminos.${amino}`) })} />
          </div>
          <div className="flex min-w-0 flex-col justify-center rounded-r-[14px] bg-sf2 py-3 pr-3 text-[14px] leading-normal low:bg-transparent low:p-0 low:text-[13px] low:leading-snug">
            <div className="text-[12px] font-semibold tracking-[.06em] text-mu uppercase">
              {t('sideChain')}
            </div>
            <div className="font-semibold">{t(`sides.${amino as Amino}`)}</div>
            <div className="text-[13px] text-mu">{t('lForm')}</div>
          </div>
        </>
      )}
      {stop && (
        <p className="m-0 rounded-[12px] bg-sf2 px-3 py-2.5 text-[14px] leading-normal">{t('stopNote')}</p>
      )}
      <div
        className={cn(
          'flex flex-col gap-2 low:gap-1.5',
          !stop && 'col-span-2 low:col-span-1 low:col-start-2',
        )}
      >
        <h3 className="m-0 text-[14px] font-medium low:text-[13px]">
          {stop ? t('otherStops') : t('same', { count: synonyms.length })}
        </h3>
        <div className="flex flex-wrap gap-1.5 low:gap-1">
          {synonyms.map((synonym) => (
            <span
              key={synonym}
              className={cn(
                'rounded-[8px] px-2.5 py-1 font-mono text-[14px] font-medium lg:px-2 low:py-0.5 low:text-[13px]',
                synonym === codon && 'ring-2 ring-ac',
              )}
              style={tile}
            >
              {synonym}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function GroupEditor({
  onSave,
  onCancel,
}: {
  onSave: (group: Omit<CustomGroup, 'id'>) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation(['codon', 'common']);
  const [name, setName] = useState('');
  const [color, setColor] = useState<CustomColor>('violet');
  const [aminos, setAminos] = useState<Amino[]>([]);
  const toggle = (amino: Amino) =>
    setAminos((previous) =>
      previous.includes(amino) ? previous.filter((a) => a !== amino) : [...previous, amino],
    );
  const valid = name.trim() !== '' && aminos.length > 0;
  const tint = customColors(color);
  return (
    <form
      className="flex flex-col gap-3 rounded-[14px] border border-bd bg-bg p-3.5 lg:absolute lg:inset-x-3 lg:top-[52px] lg:z-20 lg:shadow-[0_12px_32px_-12px_rgb(0_0_0/0.35)]"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onSave({ name: name.trim(), color, aminos });
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label
          htmlFor="codon-group-name"
          className="flex min-w-48 flex-1 flex-col gap-1.5 text-[14px] font-medium"
        >
          {t('custom.name')}
          <Input
            id="codon-group-name"
            value={name}
            maxLength={24}
            placeholder="Aromatic"
            onChange={(event) => setName(event.target.value)}
            autoFocus
          />
        </label>
        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          <legend className="mb-1.5 p-0 text-[14px] font-medium">{t('custom.color')}</legend>
          <div className="flex h-10 items-center gap-1.5">
            {CUSTOM_COLORS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={color === option}
                aria-label={t(`custom.colors.${option}`)}
                title={t(`custom.colors.${option}`)}
                onClick={() => setColor(option)}
                className={cn(
                  'size-8 cursor-pointer rounded-full border-2',
                  color === option ? 'border-tx' : 'border-transparent',
                )}
                style={{ background: CUSTOM_HUE[option] }}
              />
            ))}
          </div>
        </fieldset>
      </div>
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-1.5 flex w-full p-0 text-[14px] font-medium">
          {t('custom.aminos')}
          <span className="ml-auto font-normal text-mu">{t('custom.picked', { count: aminos.length })}</span>
        </legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-1.5">
          {AMINOS.map((amino) => {
            const on = aminos.includes(amino);
            return (
              <button
                key={amino}
                type="button"
                aria-pressed={on}
                title={t(`aminos.${amino}`)}
                onClick={() => toggle(amino)}
                className={cn(
                  'h-9 cursor-pointer rounded-[8px] border text-[14px] font-medium',
                  on ? 'border-transparent' : 'border-bd2 bg-sf text-tx hover:bg-sf2',
                )}
                style={on ? { background: tint.bg, color: tint.fg } : undefined}
              >
                {amino}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={!valid} whyDisabled={t('common:blocked.fixInput')}>
          {t('custom.save')}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t('common:actions.cancel')}
        </Button>
        <span className="ml-auto text-[13px] text-mu">{t('custom.saved')}</span>
      </div>
    </form>
  );
}
