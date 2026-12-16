/** Toolbar edits on a textarea's text and selection. Pure, so they are easy to test. */

export type FormatKind =
  'heading' | 'bold' | 'italic' | 'strike' | 'link' | 'code' | 'list' | 'task' | 'table';
export const FORMATS: FormatKind[] = [
  'heading',
  'bold',
  'italic',
  'strike',
  'link',
  'code',
  'list',
  'task',
  'table',
];

export interface Edit {
  text: string;
  start: number;
  end: number;
}

const LIST_MARK = /^\s*[-*+]\s+(\[[ xX]\]\s+)?/;
const WRAPS: Partial<Record<FormatKind, string>> = { bold: '**', italic: '_', strike: '~~' };

function lineBounds(text: string, start: number, end: number) {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const newline = text.indexOf('\n', end > start && text[end - 1] === '\n' ? end - 1 : end);
  return { from, to: newline === -1 ? text.length : newline };
}

function prefixLines(
  text: string,
  start: number,
  end: number,
  prefix: string,
  existing: RegExp,
  strip: RegExp = existing,
): Edit {
  const { from, to } = lineBounds(text, start, end);
  const lines = text.slice(from, to).split('\n');
  const all = lines.every((line) => existing.test(line));
  const changed = lines
    .map((line) => (all ? line.replace(strip, '') : `${prefix}${line.replace(strip, '')}`))
    .join('\n');
  const result = text.slice(0, from) + changed + text.slice(to);
  return { text: result, start: from, end: from + changed.length };
}

/** `placeholder` is used when nothing is selected, and is selected afterwards so typing replaces it. */
export function applyFormat(
  text: string,
  start: number,
  end: number,
  kind: FormatKind,
  placeholder: string,
): Edit {
  const selected = text.slice(start, end);
  const inner = selected || placeholder;
  const replace = (insert: string, selectFrom: number, selectLength: number): Edit => ({
    text: text.slice(0, start) + insert + text.slice(end),
    start: start + selectFrom,
    end: start + selectFrom + selectLength,
  });

  const wrap = WRAPS[kind];
  if (wrap) {
    if (selected.startsWith(wrap) && selected.endsWith(wrap) && selected.length >= wrap.length * 2) {
      const unwrapped = selected.slice(wrap.length, -wrap.length);
      return replace(unwrapped, 0, unwrapped.length);
    }
    return replace(`${wrap}${inner}${wrap}`, wrap.length, inner.length);
  }
  switch (kind) {
    case 'link': {
      const url = 'https://';
      return replace(`[${inner}](${url})`, inner.length + 3, url.length);
    }
    case 'code': {
      if (selected.includes('\n')) {
        const block = `\`\`\`\n${selected.replace(/\n$/, '')}\n\`\`\``;
        return replace(block, 3, 0);
      }
      return replace(`\`${inner}\``, 1, inner.length);
    }
    case 'heading':
      return prefixLines(text, start, end, '## ', /^#{1,6}\s+/);
    case 'list':
      return prefixLines(text, start, end, '- ', /^\s*[-*+]\s+(?!\[[ xX]\]\s)/, LIST_MARK);
    case 'task':
      return prefixLines(text, start, end, '- [ ] ', /^\s*[-*+]\s+\[[ xX]\]\s+/, LIST_MARK);
    case 'table': {
      const before = start > 0 && text[start - 1] !== '\n' ? '\n\n' : '';
      const table = `| ${inner} | Column |\n| --- | --- |\n| | |\n`;
      return replace(`${before}${table}`, before.length + 2, inner.length);
    }
    default:
      return { text, start, end };
  }
}
