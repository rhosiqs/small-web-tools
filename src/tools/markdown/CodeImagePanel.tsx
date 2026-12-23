import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Check, Input, Select } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { copyImage } from '@/lib/clipboard';
import { cn } from '@/lib/cn';
import { saveBlob } from '@/lib/download';
import { useStored, useStoredText } from '@/lib/useStored';
import { useTokens } from './CodeBlock';
import { CodeWindow } from './CodeWindow';
import {
  BACKGROUND_IDS,
  BACKGROUNDS,
  type CodeImageSettings,
  captureNode,
  DEFAULT_SETTINGS,
  FONT_SIZE,
  imageFileName,
  isSettings,
  PADDING,
  snippetName,
} from './codeImage';
import { EditorStatus } from './EditorStatus';
import {
  guessLanguage,
  highlight,
  LANGUAGE_NAMES,
  LANGUAGES,
  type Language,
  resolveLanguage,
  type Token,
} from './highlight';
import { CODE_SAMPLE } from './samples';

/** What earlier builds stored as the starting code; read as empty. */
const LEGACY_CODE_SAMPLE = `export function toBase64(text: string) {
  // UTF-8 first, so 中文 and emoji survive
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

toBase64('Hello, 世界');  // "SGVsbG8sIOS4lueVjA=="`;

type LanguageChoice = Language | 'auto' | 'plain';
const isChoice = (value: unknown): value is LanguageChoice =>
  value === 'auto' || value === 'plain' || LANGUAGES.includes(value as Language);

/** State and export for Code to image, shared with the Markdown preview's per-block "Save as image". */
export function useCodeImageExport() {
  const { t } = useTranslation(['markdown', 'common']);
  const toast = useToast();
  const [code, setCode] = useStoredText('markdown.code', CODE_SAMPLE, LEGACY_CODE_SAMPLE);
  // An empty editor shows the greyed example underneath; exports stay off until code is typed.
  const isSample = code.trim() === '';
  const [choice, setChoice] = useStored<LanguageChoice>('markdown.codeLanguage', 'auto', isChoice);
  const [settings, setSettings] = useStored<CodeImageSettings>(
    'markdown.codeImage',
    DEFAULT_SETTINGS,
    isSettings,
  );
  const [snippet, setSnippet] = useState<{ tokens: Token[][]; title: string } | null>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const snippetRef = useRef<HTMLDivElement>(null);

  const update = (patch: Partial<CodeImageSettings>) => setSettings((current) => ({ ...current, ...patch }));

  const render = async (node: HTMLElement | null) => {
    if (!node) return null;
    try {
      return await captureNode(node, settings.scale);
    } catch {
      toast(t('code.exportFailed'));
      return null;
    }
  };
  const download = async () => {
    const blob = await render(windowRef.current);
    if (!blob) return;
    const name = imageFileName(settings.title);
    saveBlob(blob, name);
    toast(t('common:toast.downloaded', { name }));
  };
  const copy = async () => {
    const blob = await render(windowRef.current);
    if (!blob) return;
    toast((await copyImage(blob)) ? t('code.copied') : t('code.copyFailed'));
  };
  /** One step from a Markdown code block to a PNG, using the current Code to image settings. */
  const saveSnippet = async (snippetCode: string, fence: string) => {
    const snippetLanguage = resolveLanguage(fence) ?? guessLanguage(snippetCode);
    const snippetTokens = await highlight(snippetCode, snippetLanguage);
    const title = snippetName(snippetLanguage);
    flushSync(() => setSnippet({ tokens: snippetTokens, title }));
    const blob = await render(snippetRef.current);
    setSnippet(null);
    if (!blob) return;
    const name = imageFileName(title);
    saveBlob(blob, name);
    toast(t('common:toast.downloaded', { name }));
  };

  const actions = (
    <div className="flex gap-1.5">
      <Button
        icon="copy"
        iconSize={16}
        onClick={copy}
        disabled={!code.trim()}
        whyDisabled={t('common:blocked.typeFirst')}
      >
        {t('code.copyImage')}
      </Button>
      <Button
        variant="primary"
        icon="download"
        iconSize={16}
        onClick={download}
        disabled={!code.trim()}
        whyDisabled={t('common:blocked.typeFirst')}
      >
        {t('code.downloadPng')}
      </Button>
    </div>
  );
  const offscreen = snippet && (
    <div aria-hidden="true" className="pointer-events-none fixed top-0 -left-[10000px]">
      <CodeWindow ref={snippetRef} tokens={snippet.tokens} settings={{ ...settings, title: snippet.title }} />
    </div>
  );

  return {
    code,
    isSample,
    setCode,
    choice,
    setChoice,
    settings,
    update,
    windowRef,
    actions,
    offscreen,
    saveSnippet,
  };
}

type Exporter = ReturnType<typeof useCodeImageExport>;

export function CodeImagePanel({ exporter }: { exporter: Exporter }) {
  const { t } = useTranslation('markdown');
  const { code, isSample, setCode, choice, setChoice, settings, update, windowRef } = exporter;
  // Highlighted here, not in the shared hook, so the Markdown modes never load a grammar for this code.
  const shown = isSample ? CODE_SAMPLE : code;
  const guessed = useMemo(() => guessLanguage(shown), [shown]);
  const language: Language | null = choice === 'auto' ? guessed : choice === 'plain' ? null : choice;
  const tokens = useTokens(shown, language);
  const editor = useRef<HTMLTextAreaElement>(null);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Card className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5 text-[14px] font-medium">
          {t('code.language')}
          <Select value={choice} onChange={(event) => setChoice(event.target.value as LanguageChoice)}>
            <option value="auto">
              {guessed ? t('code.autoFound', { name: LANGUAGE_NAMES[guessed] }) : t('code.auto')}
            </option>
            <option value="plain">{t('code.plain')}</option>
            {LANGUAGES.map((id) => (
              <option key={id} value={id}>
                {LANGUAGE_NAMES[id]}
              </option>
            ))}
          </Select>
        </label>
        <div className="flex flex-col gap-1.5 text-[14px] font-medium">
          {t('code.theme')}
          <Segmented
            stretch
            label={t('code.theme')}
            value={settings.theme}
            onChange={(theme) => update({ theme })}
            options={(['light', 'dark'] as const).map((value) => ({
              value,
              label: t(`code.themes.${value}`),
            }))}
          />
        </div>
        <div className="flex flex-col gap-1.5 text-[14px] font-medium">
          {t('code.background')}
          {/* biome-ignore lint/a11y/useSemanticElements: swatches styled as a group of toggle buttons */}
          <div role="group" aria-label={t('code.background')} className="flex gap-2">
            {BACKGROUND_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-label={t(`code.backgrounds.${id}`)}
                title={t(`code.backgrounds.${id}`)}
                aria-pressed={settings.background === id}
                onClick={() => update({ background: id })}
                className={cn(
                  'size-9 cursor-pointer rounded-[10px] border-0',
                  id === 'none' && 'checkerboard',
                  settings.background === id
                    ? 'shadow-[0_0_0_2px_var(--sf),0_0_0_4px_var(--tx)]'
                    : 'shadow-[inset_0_0_0_1px_var(--bd2)]',
                )}
                style={id === 'none' ? undefined : { background: BACKGROUNDS[id] }}
              />
            ))}
          </div>
        </div>
        <label className="flex flex-col gap-1.5 text-[14px] font-medium">
          {t('code.padding', { value: settings.padding })}
          <input
            type="range"
            min={PADDING.min}
            max={PADDING.max}
            step={4}
            value={settings.padding}
            onChange={(event) => update({ padding: Number(event.target.value) })}
            className="accent-(--ac)"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[14px] font-medium">
          {t('code.fontSize', { value: settings.fontSize })}
          <input
            type="range"
            min={FONT_SIZE.min}
            max={FONT_SIZE.max}
            value={settings.fontSize}
            onChange={(event) => update({ fontSize: Number(event.target.value) })}
            className="accent-(--ac)"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[14px] font-medium">
          {t('code.title')}
          <Input value={settings.title} onChange={(event) => update({ title: event.target.value })} />
        </label>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <Check
            label={t('code.lineNumbers')}
            checked={settings.lineNumbers}
            onChange={(lineNumbers) => update({ lineNumbers })}
          />
          <Check
            label={t('code.windowButtons')}
            checked={settings.windowButtons}
            onChange={(windowButtons) => update({ windowButtons })}
          />
        </div>
        <div className="flex flex-col gap-1.5 text-[14px] font-medium">
          {t('code.exportSize')}
          <Segmented
            stretch
            label={t('code.exportSize')}
            value={String(settings.scale) as '1' | '2' | '3'}
            onChange={(value) => update({ scale: Number(value) as 1 | 2 | 3 })}
            options={(['1', '2', '3'] as const).map((value) => ({ value, label: `${value}×` }))}
          />
        </div>
      </Card>
      <Card className="flex min-h-[520px] flex-col overflow-hidden p-0 sm:p-0">
        <div className="checkerboard flex flex-1 items-center justify-center overflow-auto p-6">
          <div className={cn('max-w-full', isSample && 'opacity-50')}>
            <CodeWindow
              ref={windowRef}
              tokens={tokens}
              settings={settings}
              editor={
                <textarea
                  ref={editor}
                  aria-label={t('code.editor')}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  spellCheck={false}
                  wrap="off"
                  style={{
                    gridArea: '1 / 1',
                    margin: 0,
                    padding: 0,
                    border: 0,
                    background: 'transparent',
                    color: 'transparent',
                    caretColor: settings.theme === 'dark' ? '#E6EDF3' : '#1F2328',
                    font: 'inherit',
                    lineHeight: 'inherit',
                    whiteSpace: 'pre',
                    resize: 'none',
                    overflow: 'hidden',
                    outline: 'none',
                    tabSize: 2,
                  }}
                />
              }
            />
          </div>
        </div>
        <EditorStatus text={code} editor={editor} />
      </Card>
    </div>
  );
}
