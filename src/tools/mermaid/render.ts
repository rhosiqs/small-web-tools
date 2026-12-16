/** Mermaid rendering, error reading and export preparation. Mermaid itself loads only when this tool opens. */
import type { DiagramTheme } from './templates';

type MermaidApi = typeof import('mermaid')['default'];
let loading: Promise<MermaidApi> | null = null;

export function loadMermaid(): Promise<MermaidApi> {
  loading ??= import('mermaid').then((module) => module.default);
  return loading;
}

/** System fonts only: exported SVG and PNG are drawn where the page's web fonts are not available. */
export const DIAGRAM_FONT = '"Trebuchet MS", Verdana, Arial, sans-serif';

export type RenderResult =
  { ok: true; svg: string } | { ok: false; line: number | null; detail: string; noType: boolean };

let counter = 0;

export async function renderDiagram(source: string, theme: DiagramTheme): Promise<RenderResult> {
  const mermaid = await loadMermaid();
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme,
    fontFamily: DIAGRAM_FONT,
    htmlLabels: false,
    flowchart: { htmlLabels: false },
    // Gantt otherwise stretches to the width of the page at render time.
    gantt: { useWidth: 800 },
  });
  counter += 1;
  const id = `mmd-${counter}`;
  try {
    const { svg } = await mermaid.render(id, source);
    return { ok: true, svg };
  } catch (error) {
    // Mermaid leaves its scratch element behind on failure.
    document.getElementById(`d${id}`)?.remove();
    return readError(error);
  }
}

/** Turn a Mermaid exception into a line number and a short detail. */
export function readError(error: unknown): Extract<RenderResult, { ok: false }> {
  const message = error instanceof Error ? error.message : String(error);
  if (/no diagram type detected|unknown diagram/i.test(message)) {
    return { ok: false, line: 1, detail: '', noType: true };
  }
  const hash = (error as { hash?: { line?: number; loc?: { first_line?: number } } } | null)?.hash;
  const fromHash = hash?.loc?.first_line ?? (typeof hash?.line === 'number' ? hash.line + 1 : undefined);
  const fromText = /line\s+(\d+)/i.exec(message)?.[1];
  const line = fromHash ?? (fromText ? Number(fromText) : null);
  const detail = message
    .split('\n')
    .filter((part) => part.trim() && !/^parse error on line/i.test(part) && !/^[-.\s^]*$/.test(part))
    .slice(-1)[0]
    ?.trim()
    .slice(0, 200);
  return { ok: false, line, detail: detail ?? '', noType: false };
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
