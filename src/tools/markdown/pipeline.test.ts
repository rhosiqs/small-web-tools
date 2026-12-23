import type { Element } from 'hast';
import { visit } from 'unist-util-visit';
import { describe, expect, it } from 'vitest';
import { codeLanguage, codeText, renderMarkdown } from './pipeline';

const render = (source: string, loadImages = false) => renderMarkdown(source, { loadImages });

describe('renderMarkdown', () => {
  it('renders GFM: tables, task lists, strikethrough', () => {
    const { html } = render('| a | b |\n| - | - |\n| 1 | 2 |\n\n- [x] done\n\n~~old~~');
    expect(html).toContain('<table>');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('<del>old</del>');
  });

  it('gives every task checkbox an explicit state', () => {
    const states: unknown[] = [];
    visit(render('- [ ] a\n\n- [x] b').tree, 'element', (node: Element) => {
      if (node.tagName === 'input') states.push(node.properties.checked);
    });
    expect(states).toEqual([false, true]);
  });

  it('keeps the HTML GitHub keeps and reports what it drops', () => {
    const { html, removed } = render(
      '<div align="center"><p style="color:red" onclick="x()">Hi</p><script>alert(1)</script><kbd>K</kbd></div>',
    );
    expect(html).toContain('<div align="center">');
    expect(html).toContain('<kbd>K</kbd>');
    expect(html).not.toContain('style=');
    expect(html).not.toContain('onclick');
    expect(html).not.toContain('alert(1)');
    expect(removed).toEqual(['style="…"', 'onclick="…"', '<script>']);
  });

  it('drops javascript: links', () => {
    const { html } = render('[x](javascript:alert(1)) <a href="javascript:alert(2)">y</a>');
    expect(html).not.toContain('javascript:');
  });

  it('blocks outside images unless allowed', () => {
    const blocked = render('![build](https://img.shields.io/badge/a-b-green) ![logo](logo.png)');
    expect(blocked.html.match(/md-img-blocked/g)).toHaveLength(2);
    expect(blocked.html).not.toContain('<img');
    expect(blocked.html).toContain('>build<');

    const allowed = render('![build](https://img.shields.io/badge/a-b-green) ![logo](logo.png)', true);
    expect(allowed.html.match(/md-img-blocked/g)).toHaveLength(1);
    expect(allowed.html).toContain('referrerpolicy="no-referrer"');
  });

  it('removes picture sources when images are blocked', () => {
    const { html } = render(
      '<picture><source srcset="https://x.test/d.png"><img src="https://x.test/l.png" alt="Logo"></picture>',
    );
    expect(html).not.toContain('srcset');
    expect(html).toContain('Logo');
  });

  it('turns GitHub alerts into callouts', () => {
    const { html } = render('> [!WARNING]\n> Be careful.');
    expect(html).toContain('class="md-alert md-alert-warning"');
    expect(html).toContain('Be careful.');
    expect(html).not.toContain('[!WARNING]');
  });

  it('opens outside links in a new tab without referrer', () => {
    expect(render('[a](https://example.org)').html).toContain('rel="noopener noreferrer nofollow"');
  });

  it('exposes the language and text of code blocks', () => {
    const { tree } = render('```bash\nnpm install\n```');
    const pre = tree.children.find(
      (node): node is Element => node.type === 'element' && node.tagName === 'pre',
    );
    expect(pre && codeLanguage(pre)).toBe('bash');
    expect(pre && codeText(pre)).toBe('npm install');
  });
  it('names task-list checkboxes after their item', () => {
    const { html } = render('- [x] Ship v1\n- [ ] Write docs');
    expect(html).toContain('aria-label="Ship v1"');
    expect(html).toContain('aria-label="Write docs"');
  });
});
