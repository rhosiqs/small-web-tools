/** SVG cleaning and sizing for safe previews and rasterising. */

export type Removed = 'script' | 'handler' | 'foreign' | 'external' | 'embed';

export interface CleanSvg {
  svg: string;
  width: number;
  height: number;
  removed: Partial<Record<Removed, number>>;
}

export type SvgError = 'empty' | 'parse' | 'not-svg';

const DROP_ELEMENTS: Record<string, Removed> = {
  script: 'script',
  foreignobject: 'foreign',
  iframe: 'embed',
  embed: 'embed',
  object: 'embed',
};

const length = (value: string | null): number | null => {
  if (!value) return null;
  const match = /^\s*([\d.]+)\s*(px)?\s*$/i.exec(value);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

/** Parse, strip active or external content, and find the intrinsic size. */
export function cleanSvg(source: string): CleanSvg | SvgError {
  if (!source.trim()) return 'empty';
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (doc.getElementsByTagName('parsererror').length) return 'parse';
  const root = doc.documentElement;
  if (root.localName !== 'svg') return 'not-svg';

  const removed: CleanSvg['removed'] = {};
  const bump = (kind: Removed) => {
    removed[kind] = (removed[kind] ?? 0) + 1;
  };

  for (const element of Array.from(root.querySelectorAll('*'))) {
    const kind = DROP_ELEMENTS[element.localName.toLowerCase()];
    if (kind) {
      bump(kind);
      element.remove();
    }
  }
  for (const element of [root, ...Array.from(root.querySelectorAll('*'))]) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      if (name.startsWith('on')) {
        bump('handler');
        element.removeAttribute(attribute.name);
      } else if (name === 'href' || name === 'xlink:href' || name === 'src') {
        const value = attribute.value.trim();
        if (!value.startsWith('#') && !/^data:image\/(png|jpe?g|gif|webp);/i.test(value)) {
          bump('external');
          element.removeAttribute(attribute.name);
        }
      } else if (name === 'style' && /url\(\s*['"]?(?!#|data:)/i.test(attribute.value)) {
        bump('external');
        element.removeAttribute(attribute.name);
      }
    }
  }
  for (const style of Array.from(root.querySelectorAll('style'))) {
    if (/@import|url\(\s*['"]?(?!#|data:)/i.test(style.textContent ?? '')) {
      bump('external');
      style.remove();
    }
  }

  if (!root.getAttribute('xmlns')) root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const viewBox = root
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  const vbWidth = viewBox?.length === 4 && viewBox[2]! > 0 ? viewBox[2]! : null;
  const vbHeight = viewBox?.length === 4 && viewBox[3]! > 0 ? viewBox[3]! : null;
  let width = length(root.getAttribute('width')) ?? vbWidth ?? 300;
  let height = length(root.getAttribute('height')) ?? vbHeight ?? 150;
  if (!length(root.getAttribute('width')) && length(root.getAttribute('height')) && vbWidth && vbHeight) {
    width = (height * vbWidth) / vbHeight;
  } else if (
    length(root.getAttribute('width')) &&
    !length(root.getAttribute('height')) &&
    vbWidth &&
    vbHeight
  ) {
    height = (width * vbHeight) / vbWidth;
  }
  return { svg: new XMLSerializer().serializeToString(root), width, height, removed };
}

export const MAX_SIDE = 8192;

export function fitSize(width: number, height: number) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Rasterise with explicit output size; the SVG is drawn through an <img>, which never runs scripts. */
export async function rasterise(
  svg: string,
  width: number,
  height: number,
  background: string | null,
): Promise<Blob> {
  const size = fitSize(width, height);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas');
    if (background) {
      context.fillStyle = background;
      context.fillRect(0, 0, size.width, size.height);
    }
    context.drawImage(image, 0, 0, size.width, size.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode'))), 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
