/** Barcode reading with zxing-wasm. The WebAssembly file is served from this site, never a CDN. */
import type { ReadResult } from 'zxing-wasm/reader';

let ready: Promise<typeof import('zxing-wasm/reader')> | null = null;

function reader() {
  ready ??= Promise.all([
    import('zxing-wasm/reader'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]).then(async ([zxing, wasm]) => {
    await zxing.prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm.default : prefix + path),
      },
      fireImmediately: true,
    });
    return zxing;
  });
  return ready;
}

export interface Found {
  text: string;
  format: string;
}

const toFound = (results: ReadResult[]): Found[] =>
  results
    .filter((result) => result.isValid && result.text)
    .map((result) => ({ text: result.text, format: result.format }));

export async function decodeImageData(image: ImageData, tryHarder = false): Promise<Found[]> {
  const zxing = await reader();
  return toFound(await zxing.readBarcodes(image, { tryHarder, maxNumberOfSymbols: 8 }));
}

/** Files go through the browser's own decoder into pixels first, so HEIC works where the browser supports it. */
export async function decodeFile(file: Blob): Promise<Found[]> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return decodeImageData(context.getImageData(0, 0, canvas.width, canvas.height), true);
}

/** Warm the decoder while the camera starts. */
export function preloadDecoder() {
  void reader();
}
