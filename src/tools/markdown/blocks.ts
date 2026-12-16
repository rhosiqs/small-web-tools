/**
 * HTML and Markdown snippets that GitHub renders in READMEs. `{{text}}` takes the selected text,
 * or the block's sample text. Image paths are placeholders for the person's own files.
 */
export interface Block {
  id: string;
  group: 'layout' | 'collapse' | 'text' | 'media' | 'alert';
  template: string;
}

export const BLOCKS: Block[] = [
  { id: 'center', group: 'layout', template: '<div align="center">\n\n{{text}}\n\n</div>' },
  {
    id: 'title',
    group: 'layout',
    template: '<h1 align="center">{{text}}</h1>\n<p align="center">One line about it.</p>',
  },
  { id: 'right', group: 'layout', template: '<div align="right">\n\n{{text}}\n\n</div>' },
  {
    id: 'columns',
    group: 'layout',
    template:
      '<table>\n  <tr>\n    <td width="50%">\n\n{{text}}\n\n    </td>\n    <td width="50%">\n\nSecond column\n\n    </td>\n  </tr>\n</table>',
  },
  { id: 'rule', group: 'layout', template: '<hr>' },
  {
    id: 'details',
    group: 'collapse',
    template: '<details>\n<summary>{{text}}</summary>\n\nHidden content goes here.\n\n</details>',
  },
  {
    id: 'detailsOpen',
    group: 'collapse',
    template: '<details open>\n<summary>{{text}}</summary>\n\nShown until closed.\n\n</details>',
  },
  { id: 'kbd', group: 'text', template: '<kbd>{{text}}</kbd>' },
  { id: 'sub', group: 'text', template: '<sub>{{text}}</sub>' },
  { id: 'sup', group: 'text', template: '<sup>{{text}}</sup>' },
  { id: 'mark', group: 'text', template: '<mark>{{text}}</mark>' },
  { id: 'ins', group: 'text', template: '<ins>{{text}}</ins>' },
  {
    id: 'badges',
    group: 'media',
    template:
      '<p align="center">\n  <img src="https://img.shields.io/badge/version-1.0.0-blue" alt="Version">\n  <img src="https://img.shields.io/badge/license-MIT-green" alt="License">\n</p>',
  },
  { id: 'image', group: 'media', template: '<img src="screenshot.png" alt="{{text}}" width="480">' },
  {
    id: 'picture',
    group: 'media',
    template:
      '<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="logo-dark.png">\n  <img src="logo-light.png" alt="{{text}}" width="240">\n</picture>',
  },
  { id: 'note', group: 'alert', template: '> [!NOTE]\n> {{text}}' },
  { id: 'tip', group: 'alert', template: '> [!TIP]\n> {{text}}' },
  { id: 'warning', group: 'alert', template: '> [!WARNING]\n> {{text}}' },
];

export const BLOCK_GROUPS = ['layout', 'collapse', 'text', 'media', 'alert'] as const;

/** Insert a block at the selection, on its own lines when it is a block-level snippet. */
export function insertBlock(text: string, start: number, end: number, block: Block, sample: string) {
  const selected = text.slice(start, end);
  const inline = block.group === 'text';
  let snippet = block.template.replaceAll('{{text}}', selected || sample);
  if (!inline) {
    const before =
      start > 0 && !text.slice(0, start).endsWith('\n\n') ? (text[start - 1] === '\n' ? '\n' : '\n\n') : '';
    const after =
      end < text.length && !text.slice(end).startsWith('\n\n') ? (text[end] === '\n' ? '\n' : '\n\n') : '';
    snippet = `${before}${snippet}${after}`;
  }
  const result = text.slice(0, start) + snippet + text.slice(end);
  return { text: result, start: start + snippet.length, end: start + snippet.length };
}
