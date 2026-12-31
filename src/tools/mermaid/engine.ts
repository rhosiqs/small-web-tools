/**
 * Draws diagrams. It runs inside the hidden frame that render.ts opens, never in the page itself, and must
 * share no code with the page: a shared chunk would load the whole app in the frame. Types are fine.
 */
import type { Drawer, RenderResult } from './render';
import type { DiagramTheme } from './templates';

/** Where the browser loaded this file from: the frame loads the same file. */
export const engineUrl = import.meta.url;

/** System fonts only: exported SVG and PNG are drawn where the page's web fonts are not available. */
const DIAGRAM_FONT = '"Trebuchet MS", Verdana, Arial, sans-serif';

const loadMermaid = () => import('mermaid').then((module) => module.default);

let counter = 0;
let blocked = false;

async function draw(source: string, theme: DiagramTheme): Promise<RenderResult> {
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
  blocked = false;
  let result: RenderResult;
  try {
    const { svg } = await mermaid.render(id, source);
    result = { ok: true, svg, blocked: false };
  } catch (error) {
    // Mermaid leaves its scratch element behind on failure.
    document.getElementById(`d${id}`)?.remove();
    result = readError(error);
  }
  // The browser reports what the frame's policy blocked in a later task.
  await new Promise((resolve) => setTimeout(resolve, 0));
  return { ...result, blocked };
}

/** Turn a Mermaid exception into a line number and a short detail. */
export function readError(error: unknown): Extract<RenderResult, { ok: false }> {
  const message = error instanceof Error ? error.message : String(error);
  if (/no diagram type detected|unknown diagram/i.test(message)) {
    return { ok: false, line: 1, detail: '', noType: true, blocked: false };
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
  return { ok: false, line, detail: detail ?? '', noType: false, blocked: false };
}

if (window.frameElement) {
  document.addEventListener('securitypolicyviolation', () => {
    blocked = true;
  });
  (window as Window & { drawer?: Drawer }).drawer = { load: loadMermaid, draw };
}
