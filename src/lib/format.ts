/** Shared display formatting. */

const sizeFormats = new Map<string, Intl.NumberFormat>();

/** Building a NumberFormat costs far more than using one, and folder trees format hundreds of sizes. */
function sizeFormat(language: string, digits: number): Intl.NumberFormat {
  const key = `${language}:${digits}`;
  let format = sizeFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(language, { maximumFractionDigits: digits });
    sizeFormats.set(key, format);
  }
  return format;
}

/** File size in decimal units, e.g. "2.8 MB". */
export function formatSize(bytes: number, language: string): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${sizeFormat(language, digits).format(value)} ${units[unit]}`;
}

/** "BodySerialNumber" → "Body serial number"; "last-modified_by" → "Last modified by". */
export function prettyName(name: string): string {
  const spaced = name
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  return (
    spaced.charAt(0).toUpperCase() +
    spaced.slice(1).replace(/ ([A-Z])([a-z])/g, (_, a: string, b: string) => ` ${a.toLowerCase()}${b}`)
  );
}

/** Upper-case file extension without the dot, or "" when there is none. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toUpperCase() : '';
}
