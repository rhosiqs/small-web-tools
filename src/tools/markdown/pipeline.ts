/** Markdown → sanitised HTML tree, following GitHub's rules for raw HTML. */
import type { Element, ElementContent, Root } from 'hast';
import { toHtml } from 'hast-util-to-html';
import { toString as hastText } from 'hast-util-to-string';
import { find, html as htmlSchema } from 'property-information';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';

export interface RenderOptions {
  /** Load images from other sites. Off by default: loading them tells those sites you visited. */
  loadImages: boolean;
}

export interface Rendered {
  tree: Root;
  /** Serialised on first read: only Copy HTML needs it, not every preview. */
  readonly html: string;
  /** What GitHub's sanitiser removes, e.g. `<script>` or `style="…"`, in order of first appearance. */
  removed: string[];
}

const schema = defaultSchema;
const allowedTags = new Set(schema.tagNames ?? []);
const attributeNames = (list: readonly (string | readonly unknown[])[] | undefined) =>
  (list ?? []).map((entry) => (typeof entry === 'string' ? entry : String(entry[0])));
const globalAttributes = new Set(attributeNames(schema.attributes?.['*']));

const tagAttributes = new Map(
  Object.entries(schema.attributes ?? {}).map(([tag, list]) => [tag, new Set(attributeNames(list))]),
);

const allowedAttribute = (tag: string, property: string) =>
  globalAttributes.has(property) || tagAttributes.get(tag)?.has(property) === true;

/** Record what the sanitiser is about to drop, so the GitHub mode can say so. */
function collectRemoved(removed: string[]) {
  const note = (label: string) => {
    if (!removed.includes(label)) removed.push(label);
  };
  return () => (tree: Root) => {
    visit(tree, 'element', (node: Element) => {
      if (!allowedTags.has(node.tagName)) {
        note(`<${node.tagName}>`);
        return;
      }
      for (const property of Object.keys(node.properties)) {
        if (!allowedAttribute(node.tagName, property)) {
          note(`${find(htmlSchema, property).attribute}="…"`);
        }
      }
    });
  };
}

const ALERTS = ['note', 'tip', 'important', 'warning', 'caution'] as const;
export type AlertKind = (typeof ALERTS)[number];

/** GitHub alerts: a blockquote that starts with [!NOTE], [!TIP] and so on. */
function alerts() {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element) => {
      if (node.tagName !== 'blockquote') return;
      const first = node.children.find((child): child is Element => child.type === 'element');
      const text = first?.children[0];
      if (first?.tagName !== 'p' || text?.type !== 'text') return;
      const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i.exec(text.value);
      if (!match) return;
      const kind = match[1]!.toLowerCase() as AlertKind;
      text.value = text.value.slice(match[0].length);
      if (!text.value && first.children[1]?.type === 'element' && first.children[1].tagName === 'br') {
        first.children.splice(0, 2);
      }
      node.tagName = 'div';
      node.properties = { className: ['md-alert', `md-alert-${kind}`], dataAlert: kind };
      if (!first.children.length) node.children.splice(node.children.indexOf(first), 1);
    });
  };
}

const isAbsolute = (url: string) => /^https?:\/\//i.test(url);

/** Outside images load only when allowed; relative ones can't be resolved here, so they never load. */
function images(options: RenderOptions) {
  return () => (tree: Root) => {
    visit(tree, 'element', (node: Element, index, parent) => {
      if (node.tagName === 'img') {
        const src = String(node.properties.src ?? '');
        if (options.loadImages && isAbsolute(src)) {
          node.properties.loading = 'lazy';
          node.properties.referrerPolicy = 'no-referrer';
          return;
        }
        const alt = String(node.properties.alt ?? '').trim();
        const placeholder: ElementContent = {
          type: 'element',
          tagName: 'span',
          properties: { className: ['md-img-blocked'], title: src },
          children: [{ type: 'text', value: alt || src.split('/').pop() || 'image' }],
        };
        if (parent && typeof index === 'number') parent.children[index] = placeholder;
        return;
      }
      if (node.tagName === 'source') {
        // <picture> sources would fetch even when the fallback <img> is blocked.
        if (!options.loadImages && parent && typeof index === 'number') {
          parent.children.splice(index, 1);
          return index;
        }
      }
      if (node.tagName === 'a' && isAbsolute(String(node.properties.href ?? ''))) {
        node.properties.target = '_blank';
        node.properties.rel = ['noopener', 'noreferrer', 'nofollow'];
      }
      return undefined;
    });
  };
}

/**
 * Task-list checkboxes get their item's text as a name, so screen readers say what is ticked, and an
 * explicit unticked state: without one, React leaves a box ticked after `[x]` is edited to `[ ]`.
 */
function taskBoxes() {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element) => {
      if (node.tagName === 'input') node.properties.checked = Boolean(node.properties.checked);
      if (node.tagName !== 'li') return;
      const box = node.children.find(
        (child): child is Element =>
          child.type === 'element' && child.tagName === 'input' && child.properties.type === 'checkbox',
      );
      if (box) box.properties.ariaLabel = hastText(node).trim();
    });
  };
}

export function renderMarkdown(source: string, options: RenderOptions): Rendered {
  const removed: string[] = [];
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(collectRemoved(removed))
    .use(rehypeSanitize, schema)
    .use(alerts)
    .use(taskBoxes)
    .use(images(options));
  const tree = processor.runSync(processor.parse(source)) as Root;
  return {
    tree,
    removed,
    get html() {
      return toHtml(tree);
    },
  };
}

/** The language named on a fenced block (`language-ts` → `ts`). */
export function codeLanguage(pre: Element): string {
  const code = pre.children.find(
    (child): child is Element => child.type === 'element' && child.tagName === 'code',
  );
  const classes = (code?.properties.className as string[] | undefined) ?? [];
  return classes.find((name) => name.startsWith('language-'))?.slice('language-'.length) ?? '';
}

export function codeText(pre: Element): string {
  return hastText(pre).replace(/\n$/, '');
}
