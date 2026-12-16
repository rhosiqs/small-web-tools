/** Small but realistic documents for tests and end-to-end checks. Not shipped in the app bundle. */
import { strToU8, zipSync } from 'fflate';

const CT =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>';

const RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>';

const CORE = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Q4 report</dc:title><dc:subject>Quarterly results</dc:subject><dc:creator>Alex Chen</dc:creator><cp:keywords>finance; Q4; draft</cp:keywords><cp:lastModifiedBy>Mei Lin</cp:lastModifiedBy><cp:revision>47</cp:revision><cp:lastPrinted>2026-12-11T01:30:00Z</cp:lastPrinted><dcterms:created xsi:type="dcterms:W3CDTF">2026-09-02T02:14:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-12T10:03:00Z</dcterms:modified></cp:coreProperties>`;

const APP = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Template>C:\\Users\\alex\\Templates\\Report.dotx</Template><TotalTime>372</TotalTime><Pages>18</Pages><Words>5120</Words><Application>Microsoft Office Word</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop><Company>Small Web Tools Ltd</Company><Manager>Jordan Wu</Manager><AppVersion>16.0000</AppVersion></Properties>`;

const CUSTOM = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="Project"><vt:lpwstr>Atlas</vt:lpwstr></property></Properties>`;

const DOCUMENT =
  '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:ins w:id="1" w:author="Mei Lin"><w:r><w:t>Hi</w:t></w:r></w:ins></w:p></w:body></w:document>';
const COMMENTS =
  '<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:comment w:id="0" w:author="Jordan Wu"/></w:comments>';

export function docxFixture(): Uint8Array {
  return zipSync({
    '[Content_Types].xml': strToU8(CT),
    '_rels/.rels': strToU8(RELS),
    'word/document.xml': strToU8(DOCUMENT),
    'word/comments.xml': strToU8(COMMENTS),
    'docProps/core.xml': strToU8(CORE),
    'docProps/app.xml': strToU8(APP),
    'docProps/custom.xml': strToU8(CUSTOM),
  });
}

export function xlsxFixture(): Uint8Array {
  return zipSync({
    '[Content_Types].xml': strToU8(CT),
    'xl/workbook.xml': strToU8(
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets><sheet name="A" sheetId="1"/><sheet name="B" sheetId="2"/></sheets></workbook>',
    ),
    'docProps/core.xml': strToU8(CORE.replace('Q4 report', 'Budget 2027')),
    'docProps/app.xml': strToU8(APP.replace('Microsoft Office Word', 'Microsoft Excel')),
  });
}

const META = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3"><office:meta><meta:initial-creator>Alex Chen</meta:initial-creator><dc:creator>Mei Lin</dc:creator><meta:creation-date>2026-09-02T10:14:00</meta:creation-date><dc:date>2026-12-12T18:03:00</dc:date><meta:editing-cycles>12</meta:editing-cycles><meta:editing-duration>PT6H12M</meta:editing-duration><meta:generator>LibreOffice/25.8</meta:generator><dc:title>Plan</dc:title><meta:document-statistic meta:page-count="3" meta:word-count="900"/><meta:user-defined meta:name="Reviewer">Jordan Wu</meta:user-defined><meta:template xlink:href="file:///home/alex/tpl.ott" xlink:type="simple"/></office:meta></office:document-meta>`;

export function odtFixture(): Uint8Array {
  return zipSync({
    mimetype: [strToU8('application/vnd.oasis.opendocument.text'), { level: 0 }],
    'meta.xml': strToU8(META),
    'content.xml': strToU8(
      '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><office:annotation><dc:creator>Sam Lee</dc:creator></office:annotation></office:document-content>',
    ),
  });
}

const XMP = `<?xpacket begin="\u{feff}" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><dc:creator><rdf:Seq><rdf:li>Alex Chen</rdf:li></rdf:Seq></dc:creator><xmp:CreatorTool>Word</xmp:CreatorTool><pdf:Producer>Quartz</pdf:Producer></rdf:Description></rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;

/** A valid one-page PDF with an Info dictionary and an uncompressed XMP stream. */
export function pdfFixture(options: { author?: string } = {}): Uint8Array {
  const author = options.author ?? '(Alex Chen)';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Metadata 5 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>',
    `<< /Title (Contract \\(signed\\)) /Author ${author} /Creator (Word) /Producer (macOS Quartz PDFContext) /CreationDate (D:20260902101400+08'00') /ModDate (D:20261212180300Z) /SourcePath (C:\\\\Users\\\\alex\\\\contract.docx) >>`,
    `<< /Type /Metadata /Subtype /XML /Length ${new TextEncoder().encode(XMP).length} >>\nstream\n${XMP}\nendstream`,
  ];
  let body = '%PDF-1.7\n';
  const offsets: number[] = [];
  const enc = new TextEncoder();
  objects.forEach((object, index) => {
    offsets.push(enc.encode(body).length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = enc.encode(body).length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) body += `${String(offset).padStart(10, '0')} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return enc.encode(body);
}
