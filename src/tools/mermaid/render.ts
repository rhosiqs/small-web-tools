/** The frame diagrams are drawn in, and export preparation. Mermaid itself loads only when this tool opens. */
import type { DiagramTheme } from './templates';

/** `blocked`: the diagram asked for something from another site and did not get it. */
export type RenderResult =
  | { ok: true; svg: string; blocked: boolean }
  | { ok: false; line: number | null; detail: string; noType: boolean; blocked: boolean };

export interface Drawer {
  load: () => Promise<unknown>;
  draw: (source: string, theme: DiagramTheme) => Promise<RenderResult>;
}

/**
 * What the frame may load while outside images are off: our own scripts and inline styles, nothing else.
 * Diagrams can name outside files in many ways (image nodes, HTML labels, CSS in their settings) and
 * escape each one, so the browser enforces this instead of a search through the source.
 */
const closedPolicy = () =>
  [
    "default-src 'none'",
    `script-src ${window.location.origin}`,
    "style-src 'unsafe-inline'",
    'img-src data:',
    'font-src data:',
    "base-uri 'none'",
  ].join('; ');

/**
 * Open a hidden frame that draws diagrams. It has the page's own security policy, and with `outside` off a
 * stricter one on top. Rejects when the diagram engine cannot load.
 */
export async function openDrawer(
  outside: boolean,
  signal: AbortSignal,
): Promise<{ draw: Drawer['draw']; outside: boolean }> {
  const { engineUrl } = await import('./engine');
  signal.throwIfAborted();
  const frame = document.createElement('iframe');
  frame.title = 'Mermaid';
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  // Text is measured in here, so the frame needs a size: `display: none` would measure nothing.
  frame.style.cssText =
    'position:fixed;top:0;left:0;width:1280px;height:800px;border:0;visibility:hidden;pointer-events:none;z-index:-1';
  const policy = outside ? '' : `<meta http-equiv="Content-Security-Policy" content="${closedPolicy()}">`;
  frame.srcdoc = `<!doctype html><html><head>${policy}<script type="module" src="${engineUrl}"></script></head><body></body></html>`;
  signal.addEventListener('abort', () => frame.remove(), { once: true });
  const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
  document.body.append(frame);
  await loaded;
  const drawer = (frame.contentWindow as (Window & { drawer?: Drawer }) | null)?.drawer;
  if (!drawer) throw new Error('engine');
  await drawer.load();
  return { draw: drawer.draw, outside };
}

export interface ExportSvg {
  svg: string;
  width: number;
  height: number;
}

/** Give the SVG a fixed size (Mermaid emits width="100%") and, when wanted, a solid background. */
export function prepareExport(svg: string, background: string | null): ExportSvg {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  const box = (root.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const fromStyle = /max-width:\s*([\d.]+)px/.exec(root.getAttribute('style') ?? '')?.[1];
  const width = box.length === 4 && box[2]! > 0 ? box[2]! : Number(fromStyle) || 800;
  const height = box.length === 4 && box[3]! > 0 ? box[3]! : 600;
  root.setAttribute('width', String(Math.ceil(width)));
  root.setAttribute('height', String(Math.ceil(height)));
  root.removeAttribute('style');
  if (background) {
    root.setAttribute('style', `background-color: ${background}`);
    const rect = doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
    if (box.length === 4) {
      rect.setAttribute('x', String(box[0]));
      rect.setAttribute('y', String(box[1]));
    }
    rect.setAttribute('width', '100%');
    rect.setAttribute('height', '100%');
    rect.setAttribute('fill', background);
    root.insertBefore(rect, root.firstChild);
  }
  return { svg: new XMLSerializer().serializeToString(root), width, height };
}

export function lineCount(source: string): number {
  return source.split('\n').length;
}
