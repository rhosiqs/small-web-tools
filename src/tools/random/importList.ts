import { isZip, readZip, text as utf8 } from '@/lib/zip';

/** Reads a list or table file into rows of cells, then helps pick the column that holds the entries. */

export type Table = string[][];

export const IMPORT_ACCEPT = '.txt,.csv,.tsv,.xlsx,text/plain,text/csv';
export const IMPORT_ERRORS = ['empty', 'unreadable', 'oldExcel', 'tooLarge'] as const;
const MAX_BYTES = 10_000_000;

export class ImportError extends Error {
  constructor(readonly reason: (typeof IMPORT_ERRORS)[number]) {
    super(reason);
  }
}

export async function readTable(file: File): Promise<Table> {
  if (file.size > MAX_BYTES) throw new ImportError('tooLarge');
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Excel 97–2003 files, and password-protected .xlsx files, are OLE containers.
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) throw new ImportError('oldExcel');
  const rows = isZip(bytes) ? await readSheet(bytes) : readText(bytes, /\.(?:csv|tsv)$/i.test(file.name));
  const table = tidy(rows);
  if (!table.length) throw new ImportError('empty');
  return table;
}

const startsWith = (bytes: Uint8Array, signature: number[]) =>
  signature.every((byte, index) => bytes[index] === byte);

/** Line breaks inside a cell would split one entry in two; blank rows and columns carry nothing. */
function tidy(rows: Table): Table {
  const cleaned = rows
    .map((row) => row.map((cell) => cell.replace(/\s*[\r\n]+\s*/g, ' ').trim()))
    .filter((row) => row.some(Boolean));
  const width = cleaned.reduce((widest, row) => Math.max(widest, row.length), 0);
  const used = Array.from({ length: width }, (_, column) => column).filter((column) =>
    cleaned.some((row) => row[column]),
  );
  // A single row is a list written across, not one entry with details.
  if (cleaned.length === 1) return used.map((column) => [cleaned[0]![column]!]);
  return cleaned.map((row) => used.map((column) => row[column] ?? ''));
}

// ── Text files ──────────────────────────────────────────────────────────────────────────────────

/**
 * UTF-8 or UTF-16 when the file says so or is valid UTF-8. Otherwise it is an older export: Excel in
 * Taiwan saves CSV as Big5, Excel in Europe and the Americas as Windows-1252.
 */
export function decodeText(bytes: Uint8Array): string {
  if (startsWith(bytes, [0xff, 0xfe])) return new TextDecoder('utf-16le').decode(bytes);
  if (startsWith(bytes, [0xfe, 0xff])) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return looksLikeBig5(bytes)
      ? new TextDecoder('big5').decode(bytes)
      : new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Big5 is byte pairs, and everyday characters start with A1–C6; accented letters sit above that. */
function looksLikeBig5(bytes: Uint8Array): boolean {
  let pairs = 0;
  let common = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    const lead = bytes[i]!;
    if (lead < 0x80) continue;
    const trail = bytes[i + 1] ?? 0;
    const paired = lead >= 0x81 && lead <= 0xfe && trail >= 0x40 && trail !== 0x7f && trail !== 0xff;
    if (!paired) return false;
    pairs += 1;
    if (lead >= 0xa1 && lead <= 0xc6) common += 1;
    i += 1;
  }
  return common * 2 >= pairs;
}

function readText(bytes: Uint8Array, isTable: boolean): Table {
  const text = decodeText(bytes);
  // Control characters mean a picture, PDF or other binary file, whatever its name says.
  if (Array.from(text.slice(0, 4000)).some((char) => char < '\t' || (char > '\r' && char < ' ')))
    throw new ImportError('unreadable');
  const lines = text.split(/\r\n?|\n/).filter((line) => line.trim());
  // "Amy, Ben, Chloe" on one line of a text file.
  if (!isTable && lines.length === 1) return [lines[0]!.split(/[\t,，、;；]/)];
  const delimiter = findDelimiter(lines, isTable);
  return delimiter ? parseDelimited(text, delimiter) : lines.map((line) => [line]);
}

/**
 * CSV and TSV files: the separator used most. Text files: only a tab on every line makes a table, so
 * entries such as "Lee, Amy" stay whole.
 */
function findDelimiter(lines: string[], isTable: boolean): string | null {
  if (!isTable) return lines.every((line) => line.includes('\t')) ? '\t' : null;
  const sample = lines
    .slice(0, 50)
    .join('\n')
    .replace(/"(?:[^"]|"")*"/g, '');
  const uses = ['\t', ',', ';'].map((delimiter) => ({
    delimiter,
    count: sample.split(delimiter).length - 1,
  }));
  // Without a separator it is still CSV: one column, whose cells may be quoted.
  return uses.reduce((best, use) => (use.count > best.count ? use : best), { delimiter: ',', count: 0 })
    .delimiter;
}

/** RFC 4180: quoted cells may hold separators, line breaks and doubled quotes. */
export function parseDelimited(text: string, delimiter: string): Table {
  const rows: Table = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"' && cell.trim() === '') {
      cell = '';
      quoted = true;
    } else if (char === delimiter) endCell();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      endRow();
    } else cell += char;
  }
  if (cell || row.length) endRow();
  return rows;
}

// ── Excel ───────────────────────────────────────────────────────────────────────────────────────

const SHEET_PART =
  /^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/;

/** The first visible sheet that has any content, in the order of the workbook's tabs. */
async function readSheet(bytes: Uint8Array): Promise<Table> {
  const entries = await readZip(bytes, (name) => SHEET_PART.test(name)).then(
    (zip) => zip.entries,
    () => null,
  );
  const workbook = entries?.get('xl/workbook.xml');
  if (!entries || !workbook) throw new ImportError('unreadable');

  const targets = new Map(
    elements(parseXml(entries.get('xl/_rels/workbook.xml.rels')), 'Relationship').map((relation) => [
      relation.getAttribute('Id'),
      (relation.getAttribute('Target') ?? '').replace(/^\/?(?:xl\/)?/, 'xl/'),
    ]),
  );
  const strings = elements(parseXml(entries.get('xl/sharedStrings.xml')), 'si').map(richText);
  for (const sheet of elements(parseXml(workbook), 'sheet')) {
    if ((sheet.getAttribute('state') ?? 'visible') !== 'visible') continue;
    const id = Array.from(sheet.attributes).find((attribute) => attribute.localName === 'id')?.value;
    const part = entries.get(targets.get(id ?? '') ?? '');
    const rows = elements(parseXml(part), 'row').map((row) => readRow(row, strings));
    if (rows.some((row) => row.some((cell) => cell.trim()))) return rows;
  }
  return [];
}

function parseXml(part: Uint8Array | undefined): Document | null {
  return part ? new DOMParser().parseFromString(utf8(part), 'application/xml') : null;
}

const elements = (parent: Document | Element | null, name: string): Element[] =>
  parent ? Array.from(parent.getElementsByTagNameNS('*', name)) : [];

/** Joins formatted runs, leaving out the phonetic guides (`rPh`) that Japanese files carry. */
const richText = (item: Element): string =>
  elements(item, 't')
    .filter((run) => (run.parentNode as Element).localName !== 'rPh')
    .map((run) => run.textContent ?? '')
    .join('');

function readRow(row: Element, strings: string[]): string[] {
  const cells: string[] = [];
  for (const cell of elements(row, 'c')) {
    const column = columnIndex(cell.getAttribute('r')) ?? cells.length;
    while (cells.length < column) cells.push('');
    const value = elements(cell, 'v')[0]?.textContent ?? '';
    const type = cell.getAttribute('t');
    cells[column] =
      type === 's' ? (strings[Number(value)] ?? '') : type === 'inlineStr' ? richText(cell) : value;
  }
  return cells;
}

/** "C7" → 2. Excel has at most 16,384 columns; anything past that is a damaged reference. */
function columnIndex(reference: string | null): number | null {
  const letters = reference?.match(/^[A-Z]{1,3}/)?.[0];
  if (!letters) return null;
  const index = Array.from(letters).reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
  return index < 16_384 ? index : null;
}

// ── Which column holds the entries ──────────────────────────────────────────────────────────────

const NAME_TITLE =
  /^(?:(?:full|student|participant)?\s*names?|participants?|attendees?|entry|entries|items?|姓名|名字|名稱|全名|(?:學生|學員|員工|中文)姓名|項目|品項)$/i;
const OTHER_TITLE =
  /^(?:no\.?|#|id|e-?mail|class|group|team|number|phone|department|title|gender|(?:first|last) name|座號|學號|編號|序號|號碼|班級|組別|部門|單位|職稱|性別|電話|手機|信箱|電子郵件|備註)$/i;

const isNumber = (cell: string) => /\d/.test(cell) && !/[^\d\s.,:/-]/.test(cell);

/** Titles are known words, or words above a column that otherwise holds only numbers. */
export function hasTitleRow(table: Table): boolean {
  const [first, ...rest] = table;
  if (!first || !rest.length) return false;
  if (first.some((cell) => NAME_TITLE.test(cell) || OTHER_TITLE.test(cell))) return true;
  return first.some((cell, column) => {
    if (!cell || isNumber(cell)) return false;
    const below = rest.map((row) => row[column]!).filter(Boolean);
    return below.length > 1 && below.every(isNumber);
  });
}

/** The column titled like a name, else the one with the most different words; words with digits are often codes. */
export function guessColumn(table: Table, titled: boolean): number {
  const [first = [], ...rest] = table;
  const named = titled ? first.findIndex((cell) => NAME_TITLE.test(cell)) : -1;
  if (named >= 0) return named;
  const rows = titled ? rest : table;
  const scores = first.map((_, column) => {
    const words = [...new Set(rows.map((row) => row[column]!))].filter((cell) => /\p{L}/u.test(cell));
    return words.filter((cell) => !/[\d@]/.test(cell)).length + words.length / 1e6;
  });
  return scores.indexOf(Math.max(...scores));
}

export function columnEntries(table: Table, column: number, titled: boolean): string[] {
  return (titled ? table.slice(1) : table).map((row) => row[column] ?? '').filter(Boolean);
}
