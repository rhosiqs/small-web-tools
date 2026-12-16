import { describe, expect, it } from 'vitest';
import { BLOCKS, insertBlock } from './blocks';
import { applyFormat } from './format';

const at = (text: string, marked: string) => {
  const start = text.indexOf(marked);
  return [start, start + marked.length] as const;
};

describe('applyFormat', () => {
  it('wraps and unwraps bold', () => {
    const edit = applyFormat('make it big', ...at('make it big', 'big'), 'bold', 'text');
    expect(edit.text).toBe('make it **big**');
    expect(edit.text.slice(edit.start, edit.end)).toBe('big');
    const back = applyFormat(edit.text, ...at(edit.text, '**big**'), 'bold', 'text');
    expect(back.text).toBe('make it big');
  });

  it('inserts a selected placeholder when nothing is selected', () => {
    const edit = applyFormat('a ', 2, 2, 'italic', 'text');
    expect(edit.text).toBe('a _text_');
    expect(edit.text.slice(edit.start, edit.end)).toBe('text');
  });

  it('makes a link and selects the URL', () => {
    const edit = applyFormat('see docs', ...at('see docs', 'docs'), 'link', 'text');
    expect(edit.text).toBe('see [docs](https://)');
    expect(edit.text.slice(edit.start, edit.end)).toBe('https://');
  });

  it('uses a fenced block for multi-line code', () => {
    const edit = applyFormat('a\nb', 0, 3, 'code', 'code');
    expect(edit.text).toBe('```\na\nb\n```');
  });

  it('toggles headings and list prefixes on every selected line', () => {
    const text = 'one\ntwo';
    const list = applyFormat(text, 0, text.length, 'list', '');
    expect(list.text).toBe('- one\n- two');
    expect(applyFormat(list.text, 0, list.text.length, 'list', '').text).toBe('one\ntwo');
    expect(applyFormat('Title', 2, 2, 'heading', '').text).toBe('## Title');
    expect(applyFormat('## Title', 0, 0, 'heading', '').text).toBe('Title');
    expect(applyFormat('Buy milk', 0, 0, 'task', '').text).toBe('- [ ] Buy milk');
  });

  it('turns a list item into a task', () => {
    expect(applyFormat('- milk', 0, 0, 'task', '').text).toBe('- [ ] milk');
  });

  it('starts a table on its own paragraph', () => {
    const edit = applyFormat('Intro', 5, 5, 'table', 'Name');
    expect(edit.text).toBe('Intro\n\n| Name | Column |\n| --- | --- |\n| | |\n');
    expect(edit.text.slice(edit.start, edit.end)).toBe('Name');
  });
});

describe('insertBlock', () => {
  const block = (id: string) => BLOCKS.find((b) => b.id === id)!;
  it('wraps the selection inline', () => {
    expect(insertBlock('press K', 6, 7, block('kbd'), 'Key').text).toBe('press <kbd>K</kbd>');
  });
  it('puts block snippets on their own paragraph', () => {
    expect(insertBlock('Intro', 5, 5, block('note'), 'Heads up').text).toBe('Intro\n\n> [!NOTE]\n> Heads up');
  });
});
