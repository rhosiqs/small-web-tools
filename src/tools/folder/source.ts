/** One interface over the three ways a browser hands us a folder. */

export interface SourceFile {
  kind: 'file';
  name: string;
  file: () => Promise<File>;
}

export interface SourceDir {
  kind: 'dir';
  name: string;
  list: () => Promise<(SourceFile | SourceDir)[]>;
}

export type SourceEntry = SourceFile | SourceDir;

interface DirectoryHandle {
  kind: 'directory';
  name: string;
  values: () => AsyncIterable<DirectoryHandle | FileHandle>;
}
interface FileHandle {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
}

/** File System Access API (Chromium's showDirectoryPicker and dropped handles). */
export function fromHandle(handle: DirectoryHandle): SourceDir {
  return {
    kind: 'dir',
    name: handle.name,
    list: async () => {
      const out: SourceEntry[] = [];
      for await (const child of handle.values()) {
        out.push(
          child.kind === 'directory'
            ? fromHandle(child)
            : { kind: 'file', name: child.name, file: () => child.getFile() },
        );
      }
      return out;
    },
  };
}

/** Drag and drop entries (webkitGetAsEntry), supported by every current browser. */
export function fromEntry(entry: FileSystemDirectoryEntry): SourceDir {
  return {
    kind: 'dir',
    name: entry.name,
    list: async () => {
      const reader = entry.createReader();
      const all: FileSystemEntry[] = [];
      // readEntries returns results in batches until it returns an empty list.
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject),
        );
        if (!batch.length) break;
        all.push(...batch);
      }
      return all.map((child) =>
        child.isDirectory
          ? fromEntry(child as FileSystemDirectoryEntry)
          : {
              kind: 'file' as const,
              name: child.name,
              file: () =>
                new Promise<File>((resolve, reject) => (child as FileSystemFileEntry).file(resolve, reject)),
            },
      );
    },
  };
}

interface Tree {
  dirs: Map<string, Tree>;
  files: File[];
}

/** <input webkitdirectory>: a flat list with relative paths, turned back into folders. */
export function fromFileList(files: File[]): SourceDir | null {
  const root: Tree = { dirs: new Map(), files: [] };
  let rootName = '';
  for (const file of files) {
    const parts = (file.webkitRelativePath || file.name).split('/');
    rootName ||= parts.length > 1 ? (parts[0] ?? '') : '';
    let node = root;
    for (const part of parts.slice(1, -1)) {
      let next = node.dirs.get(part);
      if (!next) {
        next = { dirs: new Map(), files: [] };
        node.dirs.set(part, next);
      }
      node = next;
    }
    node.files.push(file);
  }
  if (!rootName) return null;
  const build = (name: string, tree: Tree): SourceDir => ({
    kind: 'dir',
    name,
    list: async () => [
      ...[...tree.dirs].map(([child, sub]) => build(child, sub)),
      ...tree.files.map((file) => ({ kind: 'file' as const, name: file.name, file: async () => file })),
    ],
  });
  return build(rootName, root);
}

/** Folders from a drop: prefers handles (lets us skip node_modules without reading it). */
export async function fromDrop(items: DataTransferItemList): Promise<SourceDir[]> {
  const list = Array.from(items).filter((item) => item.kind === 'file');
  const withHandle = list as (DataTransferItem & { getAsFileSystemHandle?: () => Promise<unknown> })[];
  // Both calls must happen synchronously inside the drop event.
  const handles = withHandle.map((item) => item.getAsFileSystemHandle?.() ?? null);
  const entries = list.map((item) => item.webkitGetAsEntry());
  const out: SourceDir[] = [];
  for (const [index, pending] of handles.entries()) {
    const handle = (await pending?.catch(() => null)) as DirectoryHandle | FileHandle | null;
    if (handle?.kind === 'directory') {
      out.push(fromHandle(handle));
      continue;
    }
    const entry = entries[index];
    if (entry?.isDirectory) out.push(fromEntry(entry as FileSystemDirectoryEntry));
  }
  return out;
}

export async function pickFolder(): Promise<SourceDir | null | 'fallback'> {
  const picker = (window as { showDirectoryPicker?: (options?: object) => Promise<DirectoryHandle> })
    .showDirectoryPicker;
  if (!picker) return 'fallback';
  try {
    return fromHandle(await picker({ mode: 'read' }));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    return 'fallback';
  }
}
