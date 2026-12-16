export type DocGroup = 'core' | 'app' | 'custom';
export const DOC_GROUPS: DocGroup[] = ['core', 'app', 'custom'];

export type DocKind = 'docx' | 'xlsx' | 'pptx' | 'odt' | 'ods' | 'odp' | 'odg' | 'pdf';

export interface DocRow {
  id: string;
  group: DocGroup;
  /** Shared tag name, e.g. "creator" or "Company", so labels are the same across formats. */
  name: string;
  value: string;
  private: boolean;
}

export interface DocInfo {
  kind: DocKind;
  rows: DocRow[];
  pages: number | null;
  sheets: number | null;
  slides: number | null;
  /** Names found in comments and tracked changes, which cleaning does not touch. */
  people: string[];
  /** Why cleaning is not offered, or null when it is. */
  locked: 'encrypted' | 'compressed' | null;
}

/** "2026-09-02T10:14:00Z" or a Date → "2026-09-02 10:14" in local time. */
export function stamp(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Minutes → "6 h 12 min". */
export function duration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) return '';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

/** ISO 8601 duration ("PT6H12M30S", "P1DT2H") → minutes. */
export function isoMinutes(value: string): number | null {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?)?$/.exec(value.trim());
  if (!match) return null;
  const [, d = '0', h = '0', m = '0', s = '0'] = match;
  return Number(d) * 1440 + Number(h) * 60 + Number(m) + Number(s) / 60;
}

export const PATH_LIKE = /[\\/]|^[A-Za-z]:/;
