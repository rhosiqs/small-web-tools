import { type RefObject, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { countCharacters, countLines, countWords } from '@/lib/textCount';
import { useSettled } from '@/lib/useSettled';

/** Characters above which the counts wait for a pause in typing. */
const LONG_TEXT = 20_000;

const START = { line: 1, column: 1, selected: 0 };

function caretOf(area: HTMLTextAreaElement) {
  // The textarea's own value, because offsets count its line breaks and not a file's CR LF pairs.
  const { value, selectionStart, selectionEnd } = area;
  const before = value.slice(0, selectionStart);
  const lineStart = before.lastIndexOf('\n') + 1;
  return {
    line: countLines(before) || 1,
    column: countCharacters(before.slice(lineStart)) + 1,
    selected: countCharacters(value.slice(selectionStart, selectionEnd)),
  };
}

/** The bar under an editor, as in Notepad or VS Code: caret position, words, characters and lines. */
export function EditorStatus({
  text,
  editor,
}: {
  text: string;
  editor: RefObject<HTMLTextAreaElement | null>;
}) {
  const { t } = useTranslation('markdown');
  const [caret, setCaret] = useState(START);
  // biome-ignore lint/correctness/useExhaustiveDependencies: new text can move the caret without a selection event
  useEffect(() => {
    const read = () => {
      if (!editor.current) return;
      const next = caretOf(editor.current);
      setCaret((last) =>
        last.line === next.line && last.column === next.column && last.selected === next.selected
          ? last
          : next,
      );
    };
    read();
    document.addEventListener('selectionchange', read);
    return () => document.removeEventListener('selectionchange', read);
  }, [editor, text]);

  const settled = useSettled(text, text.length > LONG_TEXT ? 350 : 0);
  const counts = useMemo(
    () => ({ words: countWords(settled), characters: countCharacters(settled), lines: countLines(settled) }),
    [settled],
  );

  return (
    <div className="flex flex-wrap justify-between gap-x-4 border-t border-bd bg-sf px-4 py-1.5 text-[13px] text-mu tabular-nums">
      <span>
        {t('status.caret', { line: caret.line, column: caret.column })}
        {caret.selected > 0 && (
          <span className="max-sm:hidden">{t('status.selected', { count: caret.selected })}</span>
        )}
      </span>
      <span className="flex gap-x-4 max-sm:gap-x-2.5">
        <span>{t('status.words', { count: counts.words })}</span>
        <span>{t('status.characters', { count: counts.characters })}</span>
        <span>{t('status.lines', { count: counts.lines })}</span>
      </span>
    </div>
  );
}
