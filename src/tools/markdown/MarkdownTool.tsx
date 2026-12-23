import { toJsxRuntime } from 'hast-util-to-jsx-runtime';
import {
  type ComponentProps,
  type DragEvent,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Check } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { registerStrings } from '@/i18n';
import { bulkClass } from '@/lib/bulk';
import { copyText } from '@/lib/clipboard';
import { cn } from '@/lib/cn';
import { baseName, saveText } from '@/lib/download';
import { useMode } from '@/lib/useMode';
import { useSettled } from '@/lib/useSettled';
import { useStored, useStoredText } from '@/lib/useStored';
import { BLOCK_GROUPS, BLOCKS, type Block, insertBlock } from './blocks';
import { CodeBlock, SaveCodeImage } from './CodeBlock';
import { CodeImagePanel, useCodeImageExport } from './CodeImagePanel';
import { EditorStatus } from './EditorStatus';
import { applyFormat, type Edit, FORMATS, type FormatKind } from './format';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { type AlertKind, renderMarkdown } from './pipeline';
import { MD_SAMPLE, README_SAMPLE } from './samples';
import './markdown.css';

/** Characters above which the preview waits for a pause in typing. */
const LONG_DOCUMENT = 20_000;

registerStrings('markdown', en, zh);

const MODES = ['md', 'gh', 'code'] as const;
const MODE_ICONS = { md: 'markdown', gh: 'code', code: 'image' } as const;

const FORMAT_GLYPHS: Record<FormatKind, { glyph: string; className: string }> = {
  heading: { glyph: 'H', className: 'font-bold' },
  bold: { glyph: 'B', className: 'font-extrabold' },
  italic: { glyph: 'I', className: 'font-serif italic font-semibold' },
  strike: { glyph: 'S', className: 'line-through' },
  link: { glyph: '⌁', className: 'text-[17px]' },
  code: { glyph: '</>', className: 'font-mono text-[12px] font-semibold' },
  list: { glyph: '•', className: 'text-[18px] font-bold' },
  task: { glyph: '☑', className: '' },
  table: { glyph: '⊞', className: 'text-[16px]' },
};

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

function Alert({ node, children, ...rest }: ComponentProps<'div'> & { node?: unknown }) {
  const { t } = useTranslation('markdown');
  const kind = (rest as Record<string, unknown>)['data-alert'] as AlertKind | undefined;
  if (!kind) return <div {...rest}>{children}</div>;
  return (
    <div {...rest}>
      <p className="md-alert-title">
        <Icon name={kind === 'tip' ? 'sparkle' : 'alert'} size={16} />
        {t(`alerts.${kind}`)}
      </p>
      {children}
    </div>
  );
}

export function MarkdownTool() {
  const { t } = useTranslation(['markdown', 'common']);
  const toast = useToast();
  const [mode, setMode] = useMode(MODES, 'md');
  const [markdown, setMarkdown] = useStoredText('markdown.source', MD_SAMPLE);
  const [readme, setReadme] = useStoredText('markdown.readme', README_SAMPLE);
  const [loadImages, setLoadImages] = useStored('markdown.loadImages', false, isBoolean);
  const [fileName, setFileName] = useState<Record<'md' | 'gh', string>>({ md: 'document', gh: 'README' });
  const [blocksOpen, setBlocksOpen] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const previewCard = useRef<HTMLElement>(null);
  const pendingSelection = useRef<Edit | null>(null);
  const codeExport = useCodeImageExport();

  const textMode: 'md' | 'gh' = mode === 'gh' ? 'gh' : 'md';
  const source = textMode === 'gh' ? readme : markdown;
  const setSource = textMode === 'gh' ? setReadme : setMarkdown;
  // An empty editor previews a greyed example, which is also the editor's placeholder.
  const sample = textMode === 'gh' ? README_SAMPLE : MD_SAMPLE;
  const isSample = source.trim() === '';
  // Long documents re-render once typing pauses; parsing 50,000 characters takes about 300 ms.
  const settled = useSettled(isSample ? sample : source, source.length > LONG_DOCUMENT ? 350 : 0);
  const deferred = useDeferredValue(settled);
  const rendered = useMemo(() => renderMarkdown(deferred, { loadImages }), [deferred, loadImages]);

  const preview = useMemo(
    () =>
      toJsxRuntime(rendered.tree, {
        Fragment,
        jsx,
        jsxs,
        passNode: true,
        components: { pre: CodeBlock, div: Alert },
      }),
    [rendered],
  );

  // Restore the selection after a toolbar edit, once React has written the new text.
  useEffect(() => {
    const edit = pendingSelection.current;
    const area = editor.current;
    if (!edit || !area || area.value !== edit.text) return;
    pendingSelection.current = null;
    area.focus();
    area.setSelectionRange(edit.start, edit.end);
  });

  const applyEdit = (edit: Edit) => {
    pendingSelection.current = edit;
    setSource(edit.text);
  };
  const format = (kind: FormatKind) => {
    const area = editor.current;
    if (!area) return;
    applyEdit(applyFormat(area.value, area.selectionStart, area.selectionEnd, kind, 'text'));
  };
  const addBlock = (block: Block) => {
    const area = editor.current;
    setBlocksOpen(false);
    if (!area) return;
    applyEdit(insertBlock(area.value, area.selectionStart, area.selectionEnd, block, 'Your text'));
  };

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    const content = await file.text();
    // Start at the top, as editors do; setting the text alone leaves the caret at the end.
    flushSync(() => setSource(content));
    editor.current?.setSelectionRange(0, 0);
    editor.current?.scrollTo(0, 0);
    setFileName((names) => ({ ...names, [textMode]: baseName(file.name) || names[textMode] }));
  };
  const onDrop = (event: DragEvent) => {
    const file = event.dataTransfer.files[0];
    if (!file) return;
    event.preventDefault();
    void openFile(file);
  };
  const download = () => {
    const name = `${fileName[textMode]}.md`;
    saveText(source, name, 'text/markdown;charset=utf-8');
    toast(t('common:toast.downloaded', { name }));
  };
  const copyHtml = async () => {
    if (await copyText(rendered.html)) toast(t('htmlCopied'));
  };
  const fullscreen = () => {
    const card = previewCard.current;
    if (!card) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void card.requestFullscreen?.();
  };

  const saveBlockImage = useCallback(
    (code: string, fence: string) => void codeExport.saveSnippet(code, fence),
    [codeExport.saveSnippet],
  );

  // Close the block menu on outside click or Escape.
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!blocksOpen) return;
    const close = (event: Event) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !menu.current?.contains(event.target as Node)
      ) {
        setBlocksOpen(false);
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [blocksOpen]);

  return (
    <ToolPage id="markdown">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmented
            label={t('modeLabel')}
            value={mode}
            onChange={setMode}
            options={MODES.map((value) => ({ value, label: t(`modes.${value}`), icon: MODE_ICONS[value] }))}
          />
          {mode === 'code' ? (
            codeExport.actions
          ) : (
            <div className="flex flex-wrap gap-1.5">
              <Button icon="upload" iconSize={16} onClick={() => fileInput.current?.click()}>
                {t('open')}
              </Button>
              <input
                ref={fileInput}
                type="file"
                accept=".md,.markdown,.mdown,.txt,text/markdown,text/plain"
                hidden
                onChange={(event) => {
                  void openFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              <Button
                icon="copy"
                iconSize={16}
                onClick={copyHtml}
                disabled={isSample}
                whyDisabled={t('common:blocked.typeFirst')}
              >
                {t('copyHtml')}
              </Button>
              <Button
                variant="primary"
                icon="download"
                iconSize={16}
                onClick={download}
                disabled={isSample}
                whyDisabled={t('common:blocked.typeFirst')}
              >
                {t('downloadMd')}
              </Button>
            </div>
          )}
        </div>

        {mode === 'code' ? (
          <CodeImagePanel exporter={codeExport} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card
              className="flex h-[440px] flex-col overflow-hidden p-0 sm:p-0 lg:h-[clamp(480px,calc(100vh-170px),760px)]"
              onDragOver={(event) => event.preventDefault()}
              onDrop={onDrop}
            >
              <div className="flex flex-wrap items-center gap-0.5 border-b border-bd px-2 py-1.5">
                <div role="toolbar" aria-label={t('formatting')} className="flex flex-wrap gap-0.5">
                  {FORMATS.map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      aria-label={t(`format.${kind}`)}
                      title={t(`format.${kind}`)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => format(kind)}
                      className={cn(
                        'flex size-[34px] cursor-pointer items-center justify-center rounded-[8px] text-[15px] text-tx2 hover:bg-sf2 hover:text-tx',
                        FORMAT_GLYPHS[kind].className,
                      )}
                    >
                      {FORMAT_GLYPHS[kind].glyph}
                    </button>
                  ))}
                </div>
                <span className="flex-1" />
                {mode === 'gh' && (
                  <div ref={menu} className="relative">
                    <Button
                      size="sm"
                      icon="plus"
                      iconSize={15}
                      aria-expanded={blocksOpen}
                      aria-haspopup="true"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => setBlocksOpen((open) => !open)}
                      className="text-[13px]"
                    >
                      {t('addBlock')}
                    </Button>
                    {blocksOpen && (
                      <div className="absolute top-full right-0 z-30 mt-1 max-h-[420px] w-64 overflow-y-auto rounded-[12px] border border-bd bg-sf p-1.5 shadow-[0_12px_32px_rgba(0,0,0,.16)]">
                        {BLOCK_GROUPS.map((group) => (
                          <div key={group} className="py-1">
                            <p className="m-0 px-2.5 pb-1 text-[11.5px] font-semibold tracking-wide text-mu uppercase">
                              {t(`blockGroups.${group}`)}
                            </p>
                            {BLOCKS.filter((block) => block.group === group).map((block) => (
                              <button
                                key={block.id}
                                type="button"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => addBlock(block)}
                                className="flex w-full cursor-pointer rounded-[8px] px-2.5 py-1.5 text-left text-[14px] hover:bg-sf2"
                              >
                                {t(`blocks.${block.id}` as 'blocks.center')}
                              </button>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <textarea
                ref={editor}
                aria-label={t('source')}
                value={source}
                placeholder={sample}
                onChange={(event) => setSource(event.target.value)}
                spellCheck={false}
                className={cn(
                  'min-h-0 flex-1 resize-none border-0 bg-sf px-4 py-3 font-mono text-[14px] leading-[1.65] text-tx outline-none',
                  bulkClass(source),
                )}
              />
              <EditorStatus text={source} editor={editor} />
            </Card>

            <Card
              ref={previewCard}
              className="flex h-[440px] flex-col overflow-hidden p-0 sm:p-0 lg:h-[clamp(480px,calc(100vh-170px),760px)]"
            >
              <div className="flex min-h-[46px] items-center gap-2 border-b border-bd py-1.5 pr-2 pl-4">
                <h2 className="m-0 shrink-0 font-head text-[16px] font-bold">{t('preview')}</h2>
                {mode === 'gh' &&
                  (rendered.removed.length ? (
                    <span
                      title={rendered.removed.join(', ')}
                      className="min-w-0 truncate rounded-full bg-warn-bg px-2.5 py-0.5 text-[12.5px] font-medium text-warn"
                    >
                      {t('githubRemoves', { items: rendered.removed.join(', ') })}
                    </span>
                  ) : (
                    <span className="min-w-0 truncate rounded-full bg-ok-bg px-2.5 py-0.5 text-[12.5px] font-medium text-ok">
                      {t('githubKeepsAll')}
                    </span>
                  ))}
                <span className="flex-1" />
                <Check
                  label={t('loadImages')}
                  checked={loadImages}
                  onChange={setLoadImages}
                  className="shrink-0 text-[13px] whitespace-nowrap"
                />
                <IconButton
                  icon="expand"
                  variant="ghost"
                  size="sm"
                  label={t('fullscreen')}
                  onClick={fullscreen}
                  className="shrink-0"
                />
              </div>
              <SaveCodeImage.Provider value={saveBlockImage}>
                <article
                  // biome-ignore lint/a11y/noNoninteractiveTabindex: a long preview must scroll from the keyboard
                  tabIndex={0}
                  aria-label={t('preview')}
                  className={cn(
                    'md-body min-h-0 flex-1 overflow-auto bg-sf px-6 pt-4 pb-6',
                    isSample && 'md-sample',
                    bulkClass(deferred),
                  )}
                >
                  {deferred.trim() ? preview : <p className="text-mu">{t('empty')}</p>}
                </article>
              </SaveCodeImage.Provider>
            </Card>
          </div>
        )}
        {codeExport.offscreen}
      </div>
    </ToolPage>
  );
}
