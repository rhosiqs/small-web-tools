/** Bounded ZIP access for Office and OpenDocument packages and spreadsheets (fflate, loaded on first use). */

const MAX_ENTRIES = 5000;
const MAX_TOTAL = 400 * 1024 * 1024;

export class ZipLimitError extends Error {}

export type Entries = Map<string, Uint8Array>;

/**
 * Unzips the parts that `wanted` accepts (all when omitted), refusing archives with too many
 * entries or a declared expanded size past MAX_TOTAL, which guards against ZIP bombs.
 */
export async function readZip(
  bytes: Uint8Array,
  wanted?: (name: string) => boolean,
): Promise<{ entries: Entries; names: string[] }> {
  const { unzipSync } = await import('fflate');
  const names: string[] = [];
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (file) => {
      names.push(file.name);
      if (names.length > MAX_ENTRIES) throw new ZipLimitError('too many entries');
      if (wanted && !wanted(file.name)) return false;
      total += file.originalSize;
      if (total > MAX_TOTAL) throw new ZipLimitError('too large');
      return true;
    },
  });
  return { entries: new Map(Object.entries(files)), names };
}

/** Re-zips entries in their original order; `mimetype` (OpenDocument) stays first and stored. */
export async function writeZip(entries: Entries): Promise<Uint8Array> {
  const { zipSync } = await import('fflate');
  const out: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};
  const mimetype = entries.get('mimetype');
  if (mimetype) out.mimetype = [mimetype, { level: 0 }];
  for (const [name, data] of entries) if (name !== 'mimetype') out[name] = data;
  return zipSync(out, { level: 6 });
}

export const isZip = (bytes: Uint8Array) =>
  bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;

const decoder = new TextDecoder();
const encoder = new TextEncoder();
export const text = (data: Uint8Array | undefined) => (data ? decoder.decode(data) : '');
export const bytesOf = (value: string) => encoder.encode(value);
