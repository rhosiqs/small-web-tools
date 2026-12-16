import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { docxFixture, odtFixture, pdfFixture, xlsxFixture } from './fixtures';
import { readDocument, stripDocument, UnsupportedDocument } from './read';
import { duration, isoMinutes } from './types';

const value = (rows: { name: string; value: string }[], name: string) =>
  rows.find((row) => row.name === name)?.value;

describe('Office files', () => {
  it('reads core, app and custom properties', async () => {
    const info = await readDocument(docxFixture(), 'Q4 report.docx');
    expect(info.kind).toBe('docx');
    expect(value(info.rows, 'creator')).toBe('Alex Chen');
    expect(value(info.rows, 'Company')).toBe('Small Web Tools Ltd');
    expect(value(info.rows, 'TotalTime')).toBe('6 h 12 min');
    expect(value(info.rows, 'Project')).toBe('Atlas');
    expect(info.rows.some((row) => row.name === 'ScaleCrop')).toBe(false);
    const privateNames = info.rows.filter((row) => row.private).map((row) => row.name);
    expect(privateNames.sort()).toEqual([
      'Company',
      'Manager',
      'Template',
      'creator',
      'lastModifiedBy',
      'lastPrinted',
    ]);
    expect(info.pages).toBe(18);
    expect(info.people.sort()).toEqual(['Jordan Wu', 'Mei Lin']);
  });

  it('counts sheets', async () => {
    const info = await readDocument(xlsxFixture(), 'budget.xlsx');
    expect(info.kind).toBe('xlsx');
    expect(info.sheets).toBe(2);
  });

  it('removes private properties and keeps the rest', async () => {
    const clean = await stripDocument(docxFixture(), 'docx', 'private');
    expect(clean).not.toBeNull();
    const info = await readDocument(clean as Uint8Array, 'clean.docx');
    expect(info.rows.filter((row) => row.private)).toEqual([]);
    expect(value(info.rows, 'title')).toBe('Q4 report');
    expect(value(info.rows, 'Project')).toBe('Atlas');
    const files = unzipSync(clean as Uint8Array);
    expect(strFromU8(files['word/document.xml'] as Uint8Array)).toContain('Mei Lin');
    const core = strFromU8(files['docProps/core.xml'] as Uint8Array);
    expect(core).not.toContain('Alex Chen');
    expect(core.match(/<\?xml/g)).toHaveLength(1);
  });

  it('removes everything', async () => {
    const clean = await stripDocument(docxFixture(), 'docx', 'all');
    const info = await readDocument(clean as Uint8Array, 'clean.docx');
    expect(info.rows).toEqual([]);
  });
});

describe('OpenDocument', () => {
  it('maps meta.xml onto shared names', async () => {
    const info = await readDocument(odtFixture(), 'plan.odt');
    expect(info.kind).toBe('odt');
    expect(value(info.rows, 'creator')).toBe('Alex Chen');
    expect(value(info.rows, 'lastModifiedBy')).toBe('Mei Lin');
    expect(value(info.rows, 'TotalTime')).toBe('6 h 12 min');
    expect(value(info.rows, 'Pages')).toBe('3');
    expect(value(info.rows, 'Template')).toBe('file:///home/alex/tpl.ott');
    expect(info.rows.find((row) => row.name === 'Reviewer')?.private).toBe(true);
    expect(info.people).toEqual(['Sam Lee']);
  });

  it('keeps mimetype first and stored when cleaning', async () => {
    const clean = (await stripDocument(odtFixture(), 'odt', 'private')) as Uint8Array;
    expect(strFromU8(clean.subarray(30, 38))).toBe('mimetype');
    expect(clean[8]).toBe(0); // compression method: stored
    const info = await readDocument(clean, 'plan.odt');
    expect(info.rows.filter((row) => row.private)).toEqual([]);
    expect(value(info.rows, 'title')).toBe('Plan');
  });
});

describe('PDF', () => {
  it('reads the info dictionary and XMP', async () => {
    const info = await readDocument(pdfFixture(), 'contract.pdf');
    expect(info.kind).toBe('pdf');
    expect(value(info.rows, 'title')).toBe('Contract (signed)');
    expect(value(info.rows, 'creator')).toBe('Alex Chen');
    expect(value(info.rows, 'Producer')).toBe('macOS Quartz PDFContext');
    expect(value(info.rows, 'SourcePath')).toBe('C:\\Users\\alex\\contract.docx');
    expect(value(info.rows, 'PdfVersion')).toBe('1.7');
    expect(info.pages).toBe(1);
    expect(info.locked).toBeNull();
  });

  it('decodes UTF-16 hex strings', async () => {
    const info = await readDocument(pdfFixture({ author: '<FEFF9673660E>' }), 'x.pdf');
    expect(value(info.rows, 'creator')).toBe('陳明');
  });

  it('blanks private values in place without changing the length', async () => {
    const input = pdfFixture();
    const clean = (await stripDocument(input, 'pdf', 'private')) as Uint8Array;
    expect(clean.length).toBe(input.length);
    const text = new TextDecoder().decode(clean);
    expect(text).not.toContain('Alex Chen');
    expect(text).not.toContain('alex');
    expect(text).toContain('/Author ()');
    expect(text).toContain('Quartz');
    const info = await readDocument(clean, 'x.pdf');
    expect(info.rows.filter((row) => row.private)).toEqual([]);
  });

  it('blanks everything in all mode', async () => {
    const clean = (await stripDocument(pdfFixture(), 'pdf', 'all')) as Uint8Array;
    const info = await readDocument(clean, 'x.pdf');
    expect(info.rows.map((row) => row.name)).toEqual(['PdfVersion']);
  });

  it('refuses encrypted files', async () => {
    const bytes = new TextEncoder().encode(
      `${new TextDecoder().decode(pdfFixture())}trailer << /Encrypt 9 0 R /Info 4 0 R >>`,
    );
    const info = await readDocument(bytes, 'x.pdf');
    expect(info.locked).toBe('encrypted');
    expect(await stripDocument(bytes, 'pdf', 'private')).toBeNull();
  });
});

describe('formats', () => {
  it('rejects legacy and unknown files', async () => {
    await expect(
      readDocument(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0]), 'a.doc'),
    ).rejects.toBeInstanceOf(UnsupportedDocument);
    await expect(readDocument(new TextEncoder().encode('hello'), 'a.txt')).rejects.toBeInstanceOf(
      UnsupportedDocument,
    );
  });

  it('formats durations', () => {
    expect(duration(372)).toBe('6 h 12 min');
    expect(duration(5)).toBe('5 min');
    expect(isoMinutes('PT6H12M')).toBe(372);
    expect(isoMinutes('P1DT1H')).toBe(1500);
  });
});
