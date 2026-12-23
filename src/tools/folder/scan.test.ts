import { describe, expect, it } from 'vitest';
import { countLines, DEFAULT_SKIP, scanFolder, treeRows, treeSvg, treeText, typeOf } from './scan';
import { fromFileList, type SourceDir, type SourceEntry } from './source';

type Spec = { [name: string]: string | Uint8Array | Spec };

function fake(name: string, spec: Spec): SourceDir {
  return {
    kind: 'dir',
    name,
    list: async () =>
      Object.entries(spec).map(
        ([child, value]): SourceEntry =>
          typeof value === 'string' || value instanceof Uint8Array
            ? { kind: 'file', name: child, file: async () => new File([value as BlobPart], child) }
            : fake(child, value),
      ),
  };
}

const project = fake('app', {
  '.gitignore': 'coverage/\n*.log\n',
  'README.md': '# App\n\nHello\n',
  'debug.log': 'noise\n',
  src: {
    'main.ts': 'const a = 1;\nconst b = 2;\nexport { a, b };\n',
    components: { 'Button.tsx': 'export const Button = () => null;\n' },
    '.gitignore': 'secret.ts\n',
    'secret.ts': 'x\n',
  },
  public: { 'logo.png': new Uint8Array([137, 80, 78, 71, 0, 0, 0, 13]) },
  coverage: { 'index.html': '<html></html>' },
  node_modules: { react: { 'index.js': 'module.exports = 1;\n' } },
});

describe('scanFolder', () => {
  it('counts files, lines and sizes, following .gitignore and skip rules', async () => {
    const result = await scanFolder(project, { skip: DEFAULT_SKIP, gitignore: true, limit: 1000 });
    const names = (node: typeof result.root): string[] =>
      node.children.flatMap((child) =>
        child.kind === 'dir' ? [`${child.path}/`, ...names(child)] : [child.path],
      );
    expect(names(result.root).sort()).toEqual(
      [
        '.gitignore',
        'README.md',
        'public/',
        'public/logo.png',
        'src/',
        'src/.gitignore',
        'src/components/',
        'src/components/Button.tsx',
        'src/main.ts',
      ].sort(),
    );
    expect(result.files).toBe(6);
    expect(result.folders).toBe(3);
    expect(result.skipped.folders).toBe(2);
    expect(result.skipped.files).toBe(2);
    expect(result.skipped.names).toHaveLength(4);
    const src = result.root.children.find((child) => child.name === 'src');
    expect(src?.lines).toBe(5);
    const publicDir = result.root.children.find((child) => child.name === 'public');
    expect(publicDir?.lines).toBeNull();
    expect(result.largest?.name).toBe('main.ts');
    expect(result.types.find((type) => type.type === 'typescript')?.files).toBe(2);
  });

  it('ignores nothing when the rules are off', async () => {
    const result = await scanFolder(project, { skip: [], gitignore: false, limit: 1000 });
    expect(result.files).toBe(10);
    expect(result.skipped).toEqual({ folders: 0, files: 0, names: [] });
  });

  it('stops at the file limit', async () => {
    const result = await scanFolder(project, { skip: [], gitignore: false, limit: 4 });
    expect(result.files).toBe(4);
    expect(result.truncated).toBe(true);
  });

  it('prints a tree', async () => {
    const result = await scanFolder(project, { skip: DEFAULT_SKIP, gitignore: true, limit: 1000 });
    expect(treeText(result.root)).toBe(
      [
        'app/',
        '├── public/',
        '│   └── logo.png',
        '├── src/',
        '│   ├── components/',
        '│   │   └── Button.tsx',
        '│   ├── .gitignore',
        '│   └── main.ts',
        '├── .gitignore',
        '└── README.md',
        '',
      ].join('\n'),
    );
    expect(treeRows(result.root).find((row) => row.name === 'Button.tsx')).toEqual({
      guides: ['│   ', '│   ', '└── '],
      name: 'Button.tsx',
      dir: false,
      path: 'src/components/Button.tsx',
    });
    // The page, the copy and the files follow the order chosen in the table.
    expect(treeText(result.root, 'size').split('\n').slice(1, 3)).toEqual([
      '├── src/',
      '│   ├── components/',
    ]);
    const svg = treeSvg(result.root);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('Button.tsx');
  });
});

describe('helpers', () => {
  it('counts lines and spots binary', () => {
    const enc = new TextEncoder();
    expect(countLines(enc.encode(''))).toBe(0);
    expect(countLines(enc.encode('a'))).toBe(1);
    expect(countLines(enc.encode('a\nb\n'))).toBe(2);
    expect(countLines(new Uint8Array([1, 0, 2]))).toBeNull();
  });

  it('maps file types', () => {
    expect(typeOf('App.TSX')).toBe('typescript');
    expect(typeOf('Inter.woff2')).toBe('fonts');
    expect(typeOf('Makefile')).toBe('other');
  });

  it('rebuilds folders from a webkitdirectory list', async () => {
    const file = (path: string) => {
      const f = new File(['x'], path.split('/').pop() as string);
      Object.defineProperty(f, 'webkitRelativePath', { value: path });
      return f;
    };
    const source = fromFileList([file('proj/a.txt'), file('proj/lib/b.ts')]);
    expect(source?.name).toBe('proj');
    const entries = await source?.list();
    expect(entries?.map((entry) => entry.name).sort()).toEqual(['a.txt', 'lib']);
  });
});
