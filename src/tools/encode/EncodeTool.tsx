import { useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Banner } from '@/components/ui/Banner';
import { Button, IconButton } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { Check, Textarea } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { TruncatedNote } from '@/components/ui/TruncatedNote';
import { registerStrings } from '@/i18n';
import { bulkClass, previewOf } from '@/lib/bulk';
import { cn } from '@/lib/cn';
import { clearHandoff, handOff, peekHandoff } from '@/lib/handoff';
import { encodeInputLooksLikeNumber } from '@/lib/hexHints';
import { useMode } from '@/lib/useMode';
import { type Codec, type CodecOptions, convert, countText, DecodeError, type Direction } from './codec';
import en from './i18n/en';
import zh from './i18n/zh-TW';

registerStrings('encode', en, zh);

export const CODECS = ['base64', 'url', 'unicode', 'hex'] as const;

const SAMPLE = 'Hello, world! Small tools, big help.';

export function EncodeTool() {
  const { t } = useTranslation(['encode', 'common']);
  const [codec, setCodec] = useMode<Codec>(CODECS, 'base64');
  const navigate = useNavigate();
  // Input carried over from Number Converter when it was typed into the wrong tool.
  const [handoff] = useState(() => peekHandoff('encode'));
  useEffect(() => clearHandoff('encode'), []);
  const [direction, setDirection] = useState<Direction>(() =>
    handoff?.option === 'decode' ? 'decode' : 'encode',
  );
  const [input, setInput] = useState(handoff?.text ?? '');
  const [urlSafe, setUrlSafe] = useState(false);
  const [keepReserved, setKeepReserved] = useState(false);
  const [escapeAll, setEscapeAll] = useState(false);
  const [unicodeStyle, setUnicodeStyle] = useState<'escape' | 'codepoint'>('escape');
  const [byteBase, setByteBase] = useState<'hex' | 'decimal'>('hex');
  const [spaced, setSpaced] = useState(true);

  const options: CodecOptions = {
    urlSafe,
    keepReserved,
    escapeAll,
    unicodeStyle,
    byteBase: byteBase === 'hex' ? 16 : 10,
    spaced,
  };
  const optionsKey = JSON.stringify(options);
  // Empty input shows a greyed example (as the placeholder) and its greyed result.
  // biome-ignore lint/correctness/useExhaustiveDependencies: optionsKey captures every option value
  const sample = useMemo(() => {
    if (direction === 'encode') return SAMPLE;
    try {
      return convert(codec, 'encode', SAMPLE, options);
    } catch {
      return '';
    }
  }, [codec, direction, optionsKey]);
  const isSample = input === '';
  const source = isSample ? sample : input;
  // biome-ignore lint/correctness/useExhaustiveDependencies: optionsKey captures every option value
  const result = useMemo(() => {
    try {
      return { ok: true as const, text: convert(codec, direction, source, options) };
    } catch (error) {
      return { ok: false as const, reason: error instanceof DecodeError ? error.message : 'generic' };
    }
  }, [codec, direction, source, optionsKey]);

  const name = t(`tabs.${codec}`);
  const inCount = countText(input);
  const outCount = result.ok && !isSample ? countText(result.text) : null;
  const encoding = direction === 'encode';
  const reasonKey = (result.ok ? 'generic' : result.reason) as keyof typeof en.errors;

  const numberHint = codec === 'hex' && encodeInputLooksLikeNumber(input, direction);
  const toNumber = (carry: boolean) => {
    const text = input.trim();
    const base = direction === 'encode' ? 'dec' : 'hex';
    handOff({ to: 'number', text: carry ? text : '', option: carry ? base : undefined });
    void navigate({ to: '/number' } as never);
  };

  const option = {
    base64: <Check label={t('options.urlSafe')} checked={urlSafe} onChange={setUrlSafe} />,
    url: <Check label={t('options.keepReserved')} checked={keepReserved} onChange={setKeepReserved} />,
    unicode:
      unicodeStyle === 'escape' ? (
        <Check label={t('options.escapeAll')} checked={escapeAll} onChange={setEscapeAll} />
      ) : null,
    hex:
      byteBase === 'hex' ? <Check label={t('options.spaced')} checked={spaced} onChange={setSpaced} /> : null,
  }[codec];

  return (
    <ToolPage
      id="encode"
      tabs={CODECS.map((value) => ({ value, label: t(`tabs.${value}`) }))}
      tab={codec}
      onTab={setCodec}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label={t('direction')}
            value={direction}
            onChange={setDirection}
            options={[
              { value: 'encode', label: t('encode') },
              { value: 'decode', label: t('decode') },
            ]}
          />
          {codec === 'unicode' && (
            <Segmented
              label={t('format')}
              value={unicodeStyle}
              onChange={setUnicodeStyle}
              options={[
                { value: 'escape', label: t('styles.escape') },
                { value: 'codepoint', label: t('styles.codepoint') },
              ]}
            />
          )}
          {codec === 'hex' && (
            <Segmented
              label={t('format')}
              value={byteBase}
              onChange={setByteBase}
              options={[
                { value: 'hex', label: t('styles.hex') },
                { value: 'decimal', label: t('styles.decimal') },
              ]}
            />
          )}
        </div>
        {option}
      </div>

      <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <Card className="flex h-full flex-col">
          <CardHeader
            as="label"
            htmlFor="encode-input"
            title={encoding ? t('plainText') : t('input', { name })}
            actions={
              <Button variant="ghost" size="sm" icon="x" iconSize={16} onClick={() => setInput('')}>
                {t('common:actions.clear')}
              </Button>
            }
          />
          <Textarea
            id="encode-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={sample || t('placeholder')}
            spellCheck={false}
            aria-invalid={!result.ok}
            className="min-h-64 flex-1 bg-bg font-mono text-[15px]"
          />
          {numberHint && (
            <Banner
              tone="neutral"
              icon="convert"
              action={
                <Button size="sm" variant="secondary" onClick={() => toNumber(true)}>
                  {t('cross.numberAction')}
                </Button>
              }
              className="mt-2 items-center py-2"
            >
              {direction === 'encode'
                ? t('cross.numberHint', { input: input.trim() })
                : t('cross.hexNumberHint')}
            </Banner>
          )}
          <p className="m-0 mt-2 flex flex-wrap items-center justify-between gap-x-3 text-[13px] text-mu">
            <span>{t('count', inCount)}</span>
            {codec === 'hex' && (
              <span className="flex flex-wrap items-center gap-x-1.5">
                {t('cross.link')}
                <button
                  type="button"
                  onClick={() => toNumber(encodeInputLooksLikeNumber(input, direction))}
                  className="cursor-pointer font-medium text-ac underline-offset-2 hover:underline"
                >
                  {t('cross.open')} →
                </button>
              </span>
            )}
          </p>
        </Card>
        <div className="flex justify-center">
          <IconButton
            icon="swap"
            label={t('swap')}
            className="size-11 rounded-full max-lg:rotate-90"
            disabled={!result.ok || isSample}
            whyDisabled={isSample ? t('common:blocked.typeFirst') : t('common:blocked.fixInput')}
            onClick={() => {
              if (!result.ok) return;
              setInput(result.text);
              setDirection(encoding ? 'decode' : 'encode');
            }}
          />
        </div>
        <Card className="flex h-full flex-col">
          <CardHeader
            title={encoding ? t('result', { name }) : t('plainText')}
            actions={
              <CopyButton
                value={result.ok ? result.text : ''}
                disabled={isSample || !result.ok || !result.text}
              />
            }
          />
          {result.ok ? (
            <output
              aria-live="polite"
              className={cn(
                'block min-h-64 flex-1 overflow-auto rounded-[12px] bg-sf2 px-3.5 py-3 font-mono text-[15px] leading-relaxed break-all whitespace-pre-wrap',
                isSample && 'text-mu',
                bulkClass(result.text),
              )}
            >
              {previewOf(result.text)}
            </output>
          ) : (
            <Banner tone="warn" icon="alert" className="min-h-64 flex-1">
              <b>{t('invalidTitle', { name })}</b> {t(`errors.${reasonKey}`)}
            </Banner>
          )}
          {result.ok && <TruncatedNote text={result.text} />}
          <p className="m-0 mt-2 min-h-5 text-[13px] text-mu">{outCount ? t('count', outCount) : ''}</p>
        </Card>
      </div>
    </ToolPage>
  );
}
