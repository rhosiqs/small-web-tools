import { describe, expect, it } from 'vitest';
import { readError } from './engine';
import { prepareExport } from './render';
import { TEMPLATE_IDS, TEMPLATES } from './templates';

describe('readError', () => {
  it('spots a missing diagram type', () => {
    expect(
      readError(new Error('No diagram type detected matching given configuration for text: flowchar TD')),
    ).toEqual({
      ok: false,
      line: 1,
      detail: '',
      noType: true,
      blocked: false,
    });
  });

  it('reads the line from the parser hash first', () => {
    const error = Object.assign(
      new Error("Parse error on line 3:\n...B -- No --> \n-----------^\nExpecting 'SEMI', got 'EOF'"),
      {
        hash: { loc: { first_line: 3 } },
      },
    );
    const result = readError(error);
    expect(result.line).toBe(3);
    expect(result.detail).toBe("Expecting 'SEMI', got 'EOF'");
  });

  it('falls back to the line named in the text', () => {
    expect(readError(new Error('Parse error on line 7:\nbad')).line).toBe(7);
    expect(readError('weird').line).toBeNull();
  });
});

describe('prepareExport', () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="-8 -8 316 216" style="max-width: 316px;"><g/></svg>';

  it('fixes the size from the viewBox', () => {
    const result = prepareExport(svg, null);
    expect(result.width).toBe(316);
    expect(result.height).toBe(216);
    expect(result.svg).toContain('width="316"');
    expect(result.svg).not.toContain('max-width');
    expect(result.svg).not.toContain('<rect');
  });

  it('adds a background rectangle at the viewBox origin', () => {
    const result = prepareExport(svg, '#FFFFFF');
    expect(result.svg).toMatch(/<rect x="-8" y="-8" width="100%" height="100%" fill="#FFFFFF"/);
  });
});

describe('templates', () => {
  it('each starts with its diagram keyword', () => {
    const keywords = ['flowchart', 'sequenceDiagram', 'classDiagram', 'gantt', 'pie', 'mindmap'];
    expect(TEMPLATE_IDS.map((id) => TEMPLATES[id].split(/\s/)[0])).toEqual(keywords);
  });
});
