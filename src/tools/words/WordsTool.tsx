import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Textarea } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { registerStrings } from '@/i18n';
import { useSettled } from '@/lib/useSettled';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { durationSeconds, textStats } from './stats';

registerStrings('words', en, zh);

const SPEEDS = { slow: 200, average: 238, fast: 300 } as const;
const SPEAKING_WPM = 150;
const SAMPLE =
  'Small Web Tools is a set of little helpers that run in your browser. Paste a paragraph here and the counts update as you type.\n\nEmoji like 👍🏽 count as one character.';

export function WordsTool() {
  const { t, i18n } = useTranslation(['words', 'common']);
  const [input, setInput] = useState('');
  const isSample = input === '';
  const [speed, setSpeed] = useState<keyof typeof SPEEDS>('average');
  // Counting 1 MB of text takes about a second, so long texts count once typing pauses.
  const counted = useSettled(input, input.length > 100_000 ? 300 : 0);
  const stats = useMemo(() => textStats(isSample ? SAMPLE : counted), [counted, isSample]);
  const number = new Intl.NumberFormat(i18n.language);
  const duration = (seconds: number) =>
    seconds < 60 ? t('seconds', { count: seconds }) : t('minutes', { count: Math.round(seconds / 60) });

  const strip = [
    ['words', number.format(stats.words)],
    ['characters', number.format(stats.characters)],
    ['noSpaces', number.format(stats.noSpaces)],
    ['cjk', number.format(stats.cjk)],
    ['sentences', number.format(stats.sentences)],
    ['paragraphs', number.format(stats.paragraphs)],
    ['reading', duration(durationSeconds(stats.words, SPEEDS[speed]))],
    ['speaking', duration(durationSeconds(stats.words, SPEAKING_WPM))],
  ] as const;

  const paste = async () => {
    try {
      setInput(await navigator.clipboard.readText());
    } catch {
      // Clipboard read denied; keyboard paste still works.
    }
  };

  return (
    <ToolPage id="words">
      <dl
        aria-live="polite"
        className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-[16px] border border-bd bg-bd sm:grid-cols-4 xl:grid-cols-8"
      >
        {strip.map(([key, value]) => (
          <div key={key} className="flex flex-col gap-0.5 bg-sf px-3.5 py-2.5">
            <dt className="text-[13px] text-mu">{t(`stats.${key}`)}</dt>
            <dd
              className={`m-0 font-head text-[22px] font-extrabold tabular-nums ${isSample ? 'text-mu' : ''}`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <Card className="flex flex-col">
        <CardHeader
          as="label"
          htmlFor="words-input"
          title={t('text')}
          actions={
            <>
              <span className="text-[13px] text-mu max-sm:hidden">{t('speed')}</span>
              <Segmented
                label={t('speed')}
                value={speed}
                onChange={setSpeed}
                size="sm"
                options={(['slow', 'average', 'fast'] as const).map((value) => ({
                  value,
                  label: t(`speeds.${value}`),
                }))}
              />
              <Button variant="ghost" size="sm" onClick={paste} className="max-sm:hidden">
                {t('common:actions.paste')}
              </Button>
              <Button variant="ghost" size="sm" icon="x" iconSize={16} onClick={() => setInput('')}>
                {t('common:actions.clear')}
              </Button>
            </>
          }
          className="flex-wrap"
        />
        <Textarea
          id="words-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={SAMPLE}
          className="min-h-56 bg-bg"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-mu">
          <span>{isSample ? '' : t('note', { count: stats.lines })}</span>
          {!isSample && stats.topWords.length > 0 && (
            <span className="flex flex-wrap items-center gap-1.5">
              {t('topWords')}
              {stats.topWords.map((item) => (
                <span key={item.word} className="rounded-full bg-sf2 px-2 py-0.5 font-medium text-tx2">
                  {item.word} <b className="text-tx">{item.count}</b>
                </span>
              ))}
            </span>
          )}
        </div>
      </Card>
    </ToolPage>
  );
}
