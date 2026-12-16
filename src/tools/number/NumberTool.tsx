import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { Field, Input } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { clearHandoff, handOff, peekHandoff } from '@/lib/handoff';
import { numberInputLooksLikeBytes, numberInputLooksLikeText } from '@/lib/hexHints';
import { useMode } from '@/lib/useMode';
import { BASES, type Base, formatNumber, parseNumber, plainNumber } from './bases';
import en from './i18n/en';
import zh from './i18n/zh-TW';

registerStrings('number', en, zh);

const FROM = ['dec', 'roman'] as const;

const SAMPLE = 2026n;

export function NumberTool() {
  const { t, i18n } = useTranslation('number');
  // ?from=roman comes from the old Roman Numeral Converter links.
  const [from] = useMode(FROM, 'dec', 'from');
  const navigate = useNavigate();
  // Input carried over from Encode / Decode when it was typed into the wrong tool.
  const [handoff] = useState(() => peekHandoff('number'));
  useEffect(() => clearHandoff('number'), []);
  const [base, setBase] = useState<Base>(() =>
    BASES.includes(handoff?.option as Base) ? (handoff?.option as Base) : from,
  );
  const [input, setInput] = useState(handoff?.text ?? '');
  const lastValid = useRef<bigint>(SAMPLE);
  // Empty input works on a greyed example, shown as the placeholder.
  const sample = plainNumber(base, SAMPLE);
  const isSample = input.trim() === '';

  let value: bigint | null = null;
  try {
    value = parseNumber(base, isSample ? sample : input);
    lastValid.current = value;
  } catch {
    value = null;
  }
  const shown = value ?? lastValid.current;
  const invalid = value === null && input.trim() !== '';
  const name = t(`names.${base}`);

  const toEncode = (direction: 'encode' | 'decode') => {
    handOff({ to: 'encode', text: input, option: direction });
    void navigate({ to: '/encode', search: { mode: 'hex' } } as never);
  };
  const hint = numberInputLooksLikeText(input, base, invalid)
    ? { text: t('cross.textHint'), action: t('cross.textAction'), direction: 'encode' as const }
    : numberInputLooksLikeBytes(input, base)
      ? { text: t('cross.bytesHint'), action: t('cross.bytesAction'), direction: 'decode' as const }
      : null;

  const pickBase = (next: Base) => {
    const plain = value !== null && !isSample ? plainNumber(next, value) : '';
    setBase(next);
    setInput(plain);
  };

  return (
    <ToolPage id="number" className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Card className="flex flex-col gap-3">
        <Field
          label={<span className="font-head text-[16px] font-bold text-tx">{t('number')}</span>}
          aside={
            <Segmented
              label={t('inputBase')}
              value={base}
              onChange={pickBase}
              options={BASES.map((id) => ({ value: id, label: t(`short.${id}`) }))}
            />
          }
          hint={t('reading', { name: name.toLocaleLowerCase(i18n.language) })}
          error={
            invalid
              ? base === 'roman'
                ? t('invalidRoman')
                : t('invalid', { input: input.trim(), name: name.toLocaleLowerCase(i18n.language) })
              : undefined
          }
        >
          {(id, describedBy) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              value={input}
              placeholder={sample}
              onChange={(event) => setInput(event.target.value)}
              inputMode={base === 'dec' ? 'numeric' : 'text'}
              autoComplete="off"
              spellCheck={false}
              className="mt-1 h-14 font-mono text-[24px]"
            />
          )}
        </Field>
        {hint && (
          <Banner
            tone="neutral"
            icon="convert"
            action={
              <Button size="sm" variant="secondary" onClick={() => toEncode(hint.direction)}>
                {hint.action}
              </Button>
            }
            className="items-center py-2"
          >
            {hint.text}
          </Banner>
        )}
        <dl
          aria-label={t('results')}
          aria-live="polite"
          className={cn(
            'm-0 grid gap-px overflow-hidden rounded-[12px] border border-bd bg-bd transition-opacity',
            invalid && 'opacity-50',
          )}
        >
          {BASES.map((id) => {
            const formatted = formatNumber(id, shown, i18n.language);
            return (
              <div
                key={id}
                className={cn(
                  'grid min-h-[52px] grid-cols-[130px_minmax(0,1fr)_auto] items-center gap-3 px-3.5',
                  id === base ? 'bg-sf2' : 'bg-sf',
                )}
              >
                <dt className="text-[13px] text-tx2">{t(`names.${id}`)}</dt>
                <dd className={cn('m-0 font-mono text-[17px] font-medium break-all', isSample && 'text-mu')}>
                  {formatted ?? <span className="text-[14px] text-mu">— {t('romanRange')}</span>}
                </dd>
                <dd className="m-0">
                  <CopyButton
                    variant="ghost"
                    iconOnly
                    label={t('copyValue', { name: t(`names.${id}`) })}
                    value={formatted ?? ''}
                    disabled={isSample || !formatted}
                  />
                </dd>
              </div>
            );
          })}
        </dl>
        <p className="m-0 flex flex-wrap items-center gap-x-1.5 text-[13px] text-mu">
          {t('cross.link')}
          <button
            type="button"
            onClick={() => toEncode('encode')}
            className="cursor-pointer font-medium text-ac underline-offset-2 hover:underline"
          >
            {t('cross.open')} →
          </button>
        </p>
      </Card>
      <Card className="p-0 sm:p-0">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <h2 className="m-0 font-head text-[16px] font-bold">{t('glance')}</h2>
          <span className="text-[13px] text-mu">{t('tapToUse')}</span>
        </div>
        <table className="w-full border-collapse font-mono text-[14px]">
          <thead>
            <tr className="text-left text-[12px] text-mu">
              {(['dec', 'hex', 'oct', 'bin'] as const).map((id) => (
                <th key={id} scope="col" className="border-b border-bd px-3 py-2 font-medium">
                  {t(`short.${id}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 16 }, (_, n) => {
              const current = value !== null && value === BigInt(n);
              const use = () => {
                setBase('dec');
                setInput(String(n));
              };
              return (
                // Whole row clickable with a mouse; keyboard users use the button in the first cell.
                <tr
                  key={n}
                  onClick={use}
                  className={cn(
                    'cursor-pointer border-b border-bd last:border-0 hover:bg-sf2',
                    current && 'bg-acs',
                  )}
                >
                  <td className="p-0">
                    <button
                      type="button"
                      aria-label={t('use', { value: n })}
                      onClick={(event) => {
                        event.stopPropagation();
                        use();
                      }}
                      className="h-[29px] w-full cursor-pointer px-3 text-left"
                    >
                      {n}
                    </button>
                  </td>
                  <td className="px-3">{n.toString(16).toUpperCase()}</td>
                  <td className="px-3">{n.toString(8)}</td>
                  <td className="px-3">{n.toString(2).padStart(4, '0')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </ToolPage>
  );
}
