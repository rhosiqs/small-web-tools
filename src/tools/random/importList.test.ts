import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { columnEntries, decodeText, guessColumn, hasTitleRow, ImportError, readTable } from './importList';

const file = (content: string | Uint8Array, name: string) =>
  new File([typeof content === 'string' ? content : new Uint8Array(content)], name);
/** What the picker imports before the person changes anything. */
async function imported(content: string | Uint8Array, name: string) {
  const table = await readTable(file(content, name));
  const titled = hasTitleRow(table);
  return columnEntries(table, guessColumn(table, titled), titled);
}
const reasonFor = (content: string | Uint8Array, name: string) =>
  readTable(file(content, name)).then(
    () => null,
    (error) => (error instanceof ImportError ? error.reason : error),
  );

describe('text files', () => {
  it('reads one entry per line, keeping commas inside entries', async () => {
    expect(await imported('Lee, Amy\r\n\r\nWang, Ben\r\n', 'list.txt')).toEqual(['Lee, Amy', 'Wang, Ben']);
    expect(await imported('\ufeff王小明\n林志明\n', 'list.txt')).toEqual(['王小明', '林志明']);
  });
  it('splits a list written on one line', async () => {
    expect(await imported('Amy, Ben、陳小華', 'list.txt')).toEqual(['Amy', 'Ben', '陳小華']);
    expect(await imported('Amy,Ben,Chloe\n', 'list.csv')).toEqual(['Amy', 'Ben', 'Chloe']);
  });
  it('reads text pasted from a spreadsheet as a table', async () => {
    expect(await imported('1\t王小明\n2\t林志明', 'list.txt')).toEqual(['王小明', '林志明']);
  });
});

describe('CSV', () => {
  it('finds the name column and leaves out its title', async () => {
    expect(await imported('座號,班級,姓名\n1,三年二班,王小明\n2,三年二班,林志明\n', 'a.csv')).toEqual([
      '王小明',
      '林志明',
    ]);
    expect(await imported('ID;Name;Email\nA1;Amy;amy@example.com\nA2;Ben;ben@example.com', 'a.csv')).toEqual([
      'Amy',
      'Ben',
    ]);
  });
  it('finds names without a title row', async () => {
    expect(await imported('B10901001,A班,王小明\nB10901002,A班,林志明', 'a.csv')).toEqual([
      '王小明',
      '林志明',
    ]);
  });
  it('understands quotes, line breaks in cells and uneven rows', async () => {
    const table = await readTable(file('Name,Note\n"Lee, ""Amy""","two\nlines"\nBen\n,,\n', 'a.csv'));
    expect(table).toEqual([
      ['Name', 'Note'],
      ['Lee, "Amy"', 'two lines'],
      ['Ben', ''],
    ]);
  });
  it('keeps a first row that is an entry', () => {
    expect(hasTitleRow([['Amy'], ['Ben']])).toBe(false);
    expect(hasTitleRow([['Ticket'], ['101'], ['102']])).toBe(true);
    expect(hasTitleRow([['101'], ['102']])).toBe(false);
  });
});

describe('encodings', () => {
  it('reads Big5, as Excel in Taiwan saves CSV', () => {
    // 姓名\n王小明\n林志明
    const big5 = [0xa9, 0x6d, 0xa6, 0x57, 0x0a, 0xa4, 0xfd, 0xa4, 0x70, 0xa9, 0xfa, 0x0a];
    expect(decodeText(Uint8Array.from([...big5, 0xaa, 0x4c, 0xa7, 0xd3, 0xa9, 0xfa]))).toBe(
      '姓名\n王小明\n林志明',
    );
  });
  it('reads Windows-1252 and UTF-16', () => {
    const latin = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));
    for (const names of ['José,Zoë\n', 'Müller\nBjörn\nÅsa', 'François'])
      expect(decodeText(latin(names))).toBe(names);
    expect(decodeText(Uint8Array.from([0xff, 0xfe, 0x8b, 0x73, 0x0a, 0x00]))).toBe('王\n');
  });
});

describe('Excel', () => {
  const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const workbook = (sheets: string[], states: string[] = []) =>
    zipSync({
      '[Content_Types].xml': strToU8('<Types/>'),
      'xl/workbook.xml': strToU8(
        `<workbook ${NS} xmlns:r="urn:r"><sheets>${sheets
          .map(
            (_, i) =>
              `<sheet name="S${i}" sheetId="${i + 1}" state="${states[i] ?? 'visible'}" r:id="rId${i}"/>`,
          )
          .join('')}</sheets></workbook>`,
      ),
      'xl/_rels/workbook.xml.rels': strToU8(
        `<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i}" Target="${i % 2 ? '/xl/' : ''}worksheets/sheet${i}.xml"/>`).join('')}</Relationships>`,
      ),
      'xl/sharedStrings.xml': strToU8(
        `<sst ${NS}><si><t>姓名</t></si><si><r><t>王</t></r><r><t>小明</t></r><rPh><t>ワン</t></rPh></si></sst>`,
      ),
      ...Object.fromEntries(
        sheets.map((rows, i) => [
          `xl/worksheets/sheet${i}.xml`,
          strToU8(`<worksheet ${NS}><sheetData>${rows}</sheetData></worksheet>`),
        ]),
      ),
    });
  const people =
    '<row r="1"><c r="A1" t="inlineStr"><is><t>No.</t></is></c><c r="C1" t="s"><v>0</v></c></row>' +
    '<row r="2"><c r="A2"><v>1</v></c><c r="C2" t="s"><v>1</v></c></row>' +
    '<row r="3"><c r="A3"><v>2</v></c><c r="C3" t="str"><f>A1</f><v>林志明</v></c></row>';

  it('reads the first visible sheet with content', async () => {
    const hidden = '<row r="1"><c r="A1"><v>9</v></c></row>';
    const book = workbook([hidden, '', people], ['hidden']);
    expect(await readTable(file(book, 'a.xlsx'))).toEqual([
      ['No.', '姓名'],
      ['1', '王小明'],
      ['2', '林志明'],
    ]);
    expect(await imported(book, 'a.xlsx')).toEqual(['王小明', '林志明']);
  });
});

describe('files it cannot use', () => {
  it('says why', async () => {
    expect(await reasonFor('\n  \n', 'a.txt')).toBe('empty');
    expect(await reasonFor(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 13]), 'a.csv')).toBe(
      'unreadable',
    );
    expect(await reasonFor(zipSync({ 'word/document.xml': strToU8('<w/>') }), 'a.docx')).toBe('unreadable');
    expect(await reasonFor(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1]), 'a.xls')).toBe('oldExcel');
    expect(await reasonFor(new Uint8Array(10_000_001).fill(65), 'a.txt')).toBe('tooLarge');
  });
});
