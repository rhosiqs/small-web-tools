import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { Input, Textarea } from '@/components/ui/Field';
import { TruncatedNote } from '@/components/ui/TruncatedNote';
import { registerStrings } from '@/i18n';
import { bulkClass, previewOf } from '@/lib/bulk';
import { cn } from '@/lib/cn';
import { useMode } from '@/lib/useMode';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { CASE_OPS, CODE_OPS, type Op, parseKeep, SLASH_OPS, transform } from './transform';

registerStrings('text', en, zh);

const GROUPS = [
  { id: 'case', ops: CASE_OPS, mono: false },
  { id: 'code', ops: CODE_OPS, mono: true },
  { id: 'slashes', ops: SLASH_OPS, mono: true },
] as const;

function countWords(text: string): number {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
  let count = 0;
  for (const part of segmenter.segment(text)) if (part.isWordLike) count += 1;
  return count;
}

const SAMPLE = 'how to use the github api with node js\nC:\\Users\\alex\\Documents\\report.pdf';
const SAMPLE_KEEP = 'GitHub, API, Node.js';

export function TextTool() {
  const { t } = useTranslation(['text', 'common']);
  // ?mode=slash comes from the old Slashes Converter links.
  const [initial] = useMode(['slash', 'case'] as const, 'case');
  const [op, setOp] = useState<Op>(initial === 'slash' ? 'toForward' : 'title');
  const [input, setInput] = useState('');
  const [keep, setKeep] = useState('');
  // Empty input works on a greyed example, shown as the placeholder.
  const isSample = input === '';
  const output = useMemo(
    () =>
      isSample
        ? transform(op, SAMPLE, parseKeep(keep || SAMPLE_KEEP))
        : transform(op, input, parseKeep(keep)),
    [op, input, keep, isSample],
  );
  const words = useMemo(() => countWords(input), [input]);
  const opLabel = op in en.opNames ? t(`opNames.${op as keyof typeof en.opNames}`) : t(`ops.${op}`);
  const keepApplies = (CASE_OPS as readonly string[]).includes(op) && op !== 'invert';

  const paste = async () => {
    try {
      setInput(await navigator.clipboard.readText());
    } catch {
      // Clipboard read denied: nothing to do, the user can paste with the keyboard.
    }
  };

  return (
    <ToolPage id="text">
      <Card className="flex flex-col gap-2 py-3.5 sm:py-3.5">
        <div className="grid gap-x-6 gap-y-2 lg:grid-cols-[auto_1fr_auto_1fr]">
          {GROUPS.map((group) => (
            <div key={group.id} className="contents">
              <span className="flex h-9 items-center text-[13px] text-mu">{t(`groups.${group.id}`)}</span>
              {/* biome-ignore lint/a11y/useSemanticElements: labelled toggle group */}
              <div role="group" aria-label={t(`groups.${group.id}`)} className="flex flex-wrap gap-1.5">
                {group.ops.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={op === value}
                    title={value in en.opNames ? t(`opNames.${value as keyof typeof en.opNames}`) : undefined}
                    onClick={() => setOp(value)}
                    className={cn(
                      'h-9 cursor-pointer rounded-full border px-3 text-[14px] whitespace-nowrap',
                      group.mono && 'font-mono text-[13px]',
                      op === value ? 'border-pr bg-pr text-prf' : 'border-bd2 bg-sf text-tx hover:bg-sf2',
                    )}
                  >
                    {t(`ops.${value}`)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader
            as="label"
            htmlFor="text-input"
            title={t('input')}
            actions={
              <>
                <Button variant="ghost" size="sm" onClick={paste}>
                  {t('common:actions.paste')}
                </Button>
                <Button variant="ghost" size="sm" icon="x" iconSize={16} onClick={() => setInput('')}>
                  {t('common:actions.clear')}
                </Button>
              </>
            }
          />
          <Textarea
            id="text-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={SAMPLE}
            className="min-h-60 flex-1 bg-bg"
          />
          <p className="m-0 mt-2 text-[13px] text-mu">
            {t('count', { words, chars: Array.from(input).length })}
          </p>
        </Card>
        <Card className="flex flex-col">
          <CardHeader
            title={t('result', { op: opLabel })}
            actions={<CopyButton value={output} disabled={isSample || !output} />}
          />
          <output
            aria-live="polite"
            className={cn(
              'block min-h-60 flex-1 overflow-auto rounded-[12px] bg-sf2 px-3.5 py-3 text-[15px] leading-relaxed break-words whitespace-pre-wrap',
              !keepApplies && 'font-mono text-[14px]',
              isSample && 'text-mu',
              bulkClass(output),
            )}
          >
            {previewOf(output)}
          </output>
          <TruncatedNote text={output} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="text-keep"
              className={cn('flex items-center gap-2 text-[13px] text-tx2', !keepApplies && 'invisible')}
            >
              {t('keep')}
              <Input
                id="text-keep"
                value={keep}
                onChange={(event) => setKeep(event.target.value)}
                placeholder={SAMPLE_KEEP}
                className="h-9 w-56 text-[14px]"
              />
            </label>
            <Button
              variant="ghost"
              size="sm"
              icon="swap"
              iconSize={16}
              disabled={isSample}
              whyDisabled={t('common:blocked.typeFirst')}
              onClick={() => setInput(output)}
            >
              {t('common:actions.useAsInput')}
            </Button>
          </div>
        </Card>
      </div>
    </ToolPage>
  );
}
