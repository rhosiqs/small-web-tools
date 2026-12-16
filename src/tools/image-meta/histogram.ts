/** Tonal histogram of an image, computed in the browser from a downscaled copy of its pixels. */

export interface Histogram {
  red: Uint32Array;
  green: Uint32Array;
  blue: Uint32Array;
  luma: Uint32Array;
  pixels: number;
  /** Share of pixels with luma 0 (crushed shadows) and with any channel at 255 (blown highlights). */
  shadows: number;
  highlights: number;
}

/** Bins RGBA pixel data; fully transparent pixels are ignored. Luma uses Rec. 709 weights. */
export function histogramOf(data: Uint8ClampedArray | Uint8Array): Histogram {
  const red = new Uint32Array(256);
  const green = new Uint32Array(256);
  const blue = new Uint32Array(256);
  const luma = new Uint32Array(256);
  let pixels = 0;
  let dark = 0;
  let bright = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const y = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    red[r] = (red[r] ?? 0) + 1;
    green[g] = (green[g] ?? 0) + 1;
    blue[b] = (blue[b] ?? 0) + 1;
    luma[y] = (luma[y] ?? 0) + 1;
    pixels += 1;
    if (y === 0) dark += 1;
    if (r === 255 || g === 255 || b === 255) bright += 1;
  }
  return {
    red,
    green,
    blue,
    luma,
    pixels,
    shadows: pixels ? dark / pixels : 0,
    highlights: pixels ? bright / pixels : 0,
  };
}

/** An SVG path for one channel in a width x height box. The end bins are left out of the scale. */
export function histogramPath(
  bins: Uint32Array,
  peak: number,
  width: number,
  height: number,
  closed = true,
): string {
  if (!peak) return '';
  const step = width / 255;
  const points: string[] = [];
  for (let i = 0; i < 256; i += 1) {
    const y = height - Math.min(1, (bins[i] ?? 0) / peak) * height;
    points.push(`${(i * step).toFixed(1)} ${y.toFixed(1)}`);
  }
  return closed ? `M0 ${height}L${points.join('L')}L${width} ${height}Z` : `M${points.join('L')}`;
}

/** The tallest bin of the given channels, ignoring pure black and white so clipping spikes don't flatten the rest. */
export function histogramPeak(...channels: Uint32Array[]): number {
  let peak = 0;
  for (const bins of channels) for (let i = 1; i < 255; i += 1) peak = Math.max(peak, bins[i] ?? 0);
  return peak;
}

const LONG_EDGE = 512;

/** Decode an image (or a RAW file's preview JPEG) and compute its histogram; null when the browser can't decode it. */
export async function histogramOfBlob(blob: Blob): Promise<Histogram | null> {
  try {
    const probe = await createImageBitmap(blob);
    const scale = Math.min(1, LONG_EDGE / Math.max(probe.width, probe.height));
    const width = Math.max(1, Math.round(probe.width * scale));
    const height = Math.max(1, Math.round(probe.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(probe, 0, 0, width, height);
    probe.close();
    return histogramOf(context.getImageData(0, 0, width, height).data);
  } catch {
    return null;
  }
}
