import { describe, expect, it } from 'vitest';
import { filterVisibleTree } from '../lib/folderAnalyzerUtils.js';

const file = (path, lineCount, extra = {}) => ({ type: 'file', path, lineCount, size: lineCount * 10, ...extra });
const folder = (path, children, extra = {}) => ({
  type: 'directory',
  path,
  children,
  // Scan-time totals include every child, hidden or not.
  lineCount: children.reduce((sum, child) => sum + child.lineCount, 0),
  size: children.reduce((sum, child) => sum + child.size, 0),
  ...extra,
});

function scannedProject() {
  return folder('project', [
    file('project/app.js', 5),
    folder('project/src', [file('project/src/a.js', 2)]),
    folder('project/node_modules', [file('project/node_modules/x/i.js', 3)], { isSystemExclude: true }),
    file('project/debug.log', 1, { isIgnored: true }),
  ]);
}

describe('filterVisibleTree', () => {
  it('recounts folder totals without excluded folders', () => {
    const visible = filterVisibleTree(scannedProject(), { showSystemExclude: false, showGitignored: true });
    expect(visible.lineCount).toBe(8);
    expect(visible.children.map((child) => child.path)).not.toContain('project/node_modules');
  });

  it('drops gitignored files from the totals when they are hidden', () => {
    const visible = filterVisibleTree(scannedProject(), { showSystemExclude: false, showGitignored: false });
    expect(visible.lineCount).toBe(7);
    expect(visible.size).toBe(70);
  });

  it('keeps everything when every filter is off', () => {
    const visible = filterVisibleTree(scannedProject(), { showSystemExclude: true, showGitignored: true });
    expect(visible.lineCount).toBe(11);
  });
});
