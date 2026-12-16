import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { Textarea } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { complement, convertSequence, groupCodons, parseSequence, reverse } from './sequence';

registerStrings('dna', en, zh);

const FIGURE_BASES = 12;

function baseStyle(base: string) {
  const key = base === 'U' ? 't' : base.toLowerCase();
  if (!['a', 't', 'g', 'c'].includes(key)) return { background: 'var(--sf2)', color: 'var(--tx2)' };
  return { background: `var(--base-${key}-bg)`, color: `var(--base-${key}-fg)` };
}

const SAMPLE = "5'-ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG-3'";

export function DnaTool() {
  const { t } = useTranslation(['dna', 'common']);
  const [input, setInput] = useState('');
  // Empty input works on a greyed example, shown as the placeholder.
  const isSample = input.trim() === '';
  const [direction, setDirection] = useState<'53' | '35'>('53');
  const [group, setGroup] = useState<'none' | 'codons'>('codons');
  const parsed = useMemo(() => parseSequence(isSample ? SAMPLE : input), [input, isSample]);
  const out = useMemo(() => convertSequence(parsed, direction), [parsed, direction]);
  const rna = parsed.kind === 'rna';
  const show = (value: string) => (group === 'codons' ? groupCodons(value) : value);

  let note = t('notes.accepted');
  let noteClass = 'text-mu';
  if (parsed.ignored.length) {
    note = t('notes.ignored', { chars: parsed.ignored.join(' ') });
    noteClass = 'text-bad';
  } else if (parsed.records > 1) {
    note = t('notes.fastaMany', { count: parsed.records });
    noteClass = 'text-warn';
  } else if (parsed.mixedTU) {
    note = t('notes.mixed');
    noteClass = 'text-warn';
  } else if (parsed.hasN) {
    note = t('notes.n');
    noteClass = 'text-warn';
  }

  const rows = [
    {
      key: 'reverseComplement',
      label: t('rows.reverseComplement'),
      dir: t('dirs.d53'),
      value: show(out.reverseComplement),
      copy: out.reverseComplement,
    },
    {
      key: 'complement',
      label: t('rows.complement'),
      dir: t('dirs.d35'),
      value: show(out.complement),
      copy: out.complement,
    },
    {
      key: 'reverse',
      label: t('rows.reverse'),
      dir: t('dirs.asTyped'),
      value: show(out.reverse),
      copy: out.reverse,
    },
    {
      key: 'transcribed',
      label: rna ? t('rows.transcribedRna') : t('rows.transcribedDna'),
      dir: t('dirs.d53'),
      value: show(out.transcribed),
      copy: out.transcribed,
    },
    {
      key: 'protein',
      label: t('rows.protein'),
      dir: t('dirs.oneLetter'),
      value: group === 'codons' ? Array.from(out.protein).join(' ') : out.protein,
      copy: out.protein,
    },
  ];

  const s53 = direction === '53' ? parsed.bases : reverse(parsed.bases);
  const top = Array.from(s53.slice(0, FIGURE_BASES));
  const bottom = Array.from(complement(s53.slice(0, FIGURE_BASES), rna));

  return (
    <ToolPage id="dna">
      <Card className="flex flex-col gap-3">
        <CardHeader
          as="label"
          htmlFor="dna-input"
          title={t('sequence')}
          className="mb-0"
          actions={
            <>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[12px] font-bold',
                  parsed.kind === 'empty' ? 'bg-sf2 text-mu' : 'bg-ok-bg text-ok',
                )}
              >
                {t(`types.${parsed.kind}`)}
              </span>
              <span className="text-[13px] text-mu tabular-nums">
                {t('length', { count: parsed.bases.length, gc: parsed.gcPercent })}
              </span>
              <Button variant="ghost" size="sm" icon="x" iconSize={16} onClick={() => setInput('')}>
                {t('common:actions.clear')}
              </Button>
            </>
          }
        />
        <Textarea
          id="dna-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={SAMPLE}
          spellCheck={false}
          className="min-h-20 bg-bg font-mono text-[16px] tracking-wide break-all"
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-2 text-[13px] text-tx2">
            {t('direction')}
            <Segmented
              label={t('direction')}
              value={direction}
              onChange={setDirection}
              size="sm"
              options={[
                { value: '53', label: '5′→3′' },
                { value: '35', label: '3′→5′' },
              ]}
            />
          </span>
          <span className="flex items-center gap-2 text-[13px] text-tx2">
            {t('group')}
            <Segmented
              label={t('group')}
              value={group}
              onChange={setGroup}
              size="sm"
              options={[
                { value: 'none', label: t('groups.none') },
                { value: 'codons', label: t('groups.codons') },
              ]}
            />
          </span>
          <p role="status" className={cn('m-0 ml-auto text-[13px]', noteClass)}>
            {note}
          </p>
        </div>
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <dl
          aria-label={t('results')}
          className="m-0 grid gap-px overflow-hidden rounded-[16px] border border-bd bg-bd"
        >
          {rows.map((row, index) => (
            <div
              key={row.key}
              className={cn(
                'grid min-h-14 grid-cols-[150px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 max-sm:grid-cols-[minmax(0,1fr)_auto]',
                index === 0 ? 'bg-acs' : 'bg-sf',
              )}
            >
              <dt className="flex flex-col">
                <span className="text-[14px] font-semibold">{row.label}</span>
                <span className="font-mono text-[11px] text-mu">{row.dir}</span>
              </dt>
              <dd
                className={cn(
                  'm-0 font-mono text-[15px] tracking-wide break-all max-sm:order-3 max-sm:col-span-2',
                  isSample && 'text-mu',
                )}
              >
                {row.value || '—'}
              </dd>
              <dd className="m-0">
                <CopyButton
                  variant="ghost"
                  iconOnly
                  label={t('copyRow', { name: row.label })}
                  value={row.copy}
                  disabled={isSample || !row.copy}
                />
              </dd>
            </div>
          ))}
        </dl>
        <Card>
          <CardHeader
            title={t('doubleStrand')}
            actions={<span className="text-[13px] text-mu">{t('firstBases', { count: FIGURE_BASES })}</span>}
          />
          <figure className="m-0" aria-label={t('figureLabel', { count: FIGURE_BASES })}>
            <div className="grid grid-cols-[24px_repeat(12,minmax(0,1fr))_24px] items-center gap-x-1 gap-y-1 font-mono text-[12px]">
              <span className="text-mu">5′</span>
              {Array.from({ length: FIGURE_BASES }, (_, i) => (
                <span
                  key={`t${i}`}
                  className={cn(
                    'flex h-7 items-center justify-center rounded-[6px] text-[14px] font-semibold',
                    isSample && 'opacity-50',
                  )}
                  style={top[i] ? baseStyle(top[i]) : undefined}
                >
                  {top[i] ?? ''}
                </span>
              ))}
              <span className="text-right text-mu">3′</span>
              <span />
              {Array.from({ length: FIGURE_BASES }, (_, i) => (
                <span
                  key={`b${i}`}
                  aria-hidden="true"
                  className={cn('flex h-4 justify-center gap-[3px]', isSample && 'opacity-50')}
                >
                  {top[i] &&
                    Array.from({ length: /[GC]/.test(top[i]) ? 3 : 2 }, (_, k) => (
                      <span key={k} className="h-full w-px bg-bd2" />
                    ))}
                </span>
              ))}
              <span />
              <span className="text-mu">3′</span>
              {Array.from({ length: FIGURE_BASES }, (_, i) => (
                <span
                  key={`c${i}`}
                  className={cn(
                    'flex h-7 items-center justify-center rounded-[6px] text-[14px] font-semibold',
                    isSample && 'opacity-50',
                  )}
                  style={bottom[i] ? baseStyle(bottom[i]) : undefined}
                >
                  {bottom[i] ?? ''}
                </span>
              ))}
              <span className="text-right text-mu">5′</span>
            </div>
            <figcaption className="mt-3 flex flex-wrap items-center gap-3 text-[13px] text-tx2">
              {(rna ? 'AUGC' : 'ATGC').split('').map((base) => (
                <span key={base} className="flex items-center gap-1.5">
                  <span className="size-3 rounded-[3px]" style={baseStyle(base)} />
                  {base}
                </span>
              ))}
              <span className="text-mu">{t('bonds')}</span>
            </figcaption>
          </figure>
        </Card>
      </div>
    </ToolPage>
  );
}
