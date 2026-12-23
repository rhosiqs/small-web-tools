import { useEffect, useRef, useState } from 'react';

/**
 * Accepts files dropped anywhere in the window, for tools that don't keep a drop zone on screen.
 * Returns how many files are being dragged over it right now.
 */
export function useWindowDrop(onFiles: (files: File[]) => void, enabled: boolean): number {
  const [count, setCount] = useState(0);
  const latest = useRef(onFiles);
  latest.current = onFiles;
  useEffect(() => {
    if (!enabled) return;
    let depth = 0;
    const withFiles = (listener: (data: DataTransfer) => void) => (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      listener(event.dataTransfer);
    };
    const enter = withFiles((data) => {
      depth += 1;
      setCount(Math.max(1, data.items.length));
    });
    const over = withFiles((data) => {
      data.dropEffect = 'copy';
    });
    const leave = withFiles(() => {
      depth = Math.max(0, depth - 1);
      if (!depth) setCount(0);
    });
    const drop = withFiles((data) => {
      depth = 0;
      setCount(0);
      const files = Array.from(data.files);
      if (files.length) latest.current(files);
    });
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
      setCount(0);
    };
  }, [enabled]);
  return count;
}
