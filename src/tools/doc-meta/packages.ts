/** Office Open XML (docx/xlsx/pptx) and OpenDocument (odt/ods/odp/odg) metadata: read and clean. */

import { bytesOf, type Entries, text } from '@/lib/zip';
import { type DocGroup, type DocKind, type DocRow, duration, isoMinutes, PATH_LIKE, stamp } from './types';

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';
const MAX_PEOPLE = 20;

function parse(xml: string): Document | null {
  if (!xml) return null;
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  return doc.getElementsByTagName('parsererror').length ? null : doc;
}

function serialise(doc: Document): Uint8Array {
  return bytesOf(XML_DECLARATION + new XMLSerializer().serializeToString(doc.documentElement));
}

const elements = (parent: Element) => Array.from(parent.children);

/* ---------- Office Open XML ---------- */

const CORE_DATES = new Set(['created', 'modified', 'lastPrinted']);
const CORE_PRIVATE = new Set(['creator', 'lastModifiedBy', 'lastPrinted']);
const APP_SKIP = new Set([
  'HeadingPairs',
  'TitlesOfParts',
  'ScaleCrop',
  'LinksUpToDate',
  'SharedDoc',
  'HyperlinksChanged',
  'DocSecurity',
]);
const APP_PRIVATE = new Set(['Company', 'Manager', 'HyperlinkBase']);
const CUSTOM_PRIVATE =
  /owner|author|by$|email|client|person|user|name|review|editor|approv|manager|contact|sign/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;

function officeCore(doc: Document): DocRow[] {
  return elements(doc.documentElement).flatMap((el) => {
    const name = el.localName;
    const raw = el.textContent?.trim() ?? '';
    if (!raw) return [];
    return [
      {
        id: `core/${name}`,
        group: 'core' as const,
        name,
        value: CORE_DATES.has(name) ? stamp(raw) : raw,
        private: CORE_PRIVATE.has(name),
      },
    ];
  });
}

function appPrivate(name: string, value: string): boolean {
  return APP_PRIVATE.has(name) || (name === 'Template' && PATH_LIKE.test(value));
}

function officeApp(doc: Document): DocRow[] {
  return elements(doc.documentElement).flatMap((el) => {
    const name = el.localName;
    const raw = el.textContent?.trim() ?? '';
    if (APP_SKIP.has(name) || el.children.length || !raw) return [];
    const value = name === 'TotalTime' ? duration(Number(raw)) : raw;
    return [{ id: `app/${name}`, group: 'app' as const, name, value, private: appPrivate(name, raw) }];
  });
}

function customPrivate(name: string, value: string): boolean {
  return CUSTOM_PRIVATE.test(name) || EMAIL.test(value);
}

function officeCustom(doc: Document): DocRow[] {
  return elements(doc.documentElement).flatMap((el) => {
    const name = el.getAttribute('name') ?? '';
    const value = el.firstElementChild?.textContent?.trim() ?? '';
    if (!name) return [];
    return [
      { id: `custom/${name}`, group: 'custom' as const, name, value, private: customPrivate(name, value) },
    ];
  });
}

function collect(xml: string, pattern: RegExp, into: Set<string>) {
  for (const match of xml.matchAll(pattern)) {
    const name = decodeEntities(match[1] ?? '').trim();
    if (name && into.size < MAX_PEOPLE) into.add(name);
  }
}

function decodeEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');
}

/** Parts worth reading for metadata and for names left in comments or tracked changes. */
export function wantedPart(name: string): boolean {
  return (
    name === '[Content_Types].xml' ||
    name === 'mimetype' ||
    name.startsWith('docProps/') ||
    name === 'meta.xml' ||
    name === 'content.xml' ||
    name === 'word/comments.xml' ||
    name === 'word/document.xml' ||
    name === 'word/people.xml' ||
    name === 'xl/workbook.xml' ||
    /^xl\/comments\d*\.xml$/.test(name) ||
    name === 'xl/persons/person.xml' ||
    name === 'ppt/commentAuthors.xml' ||
    name === 'ppt/authors.xml'
  );
}

export function officeKind(entries: Entries, names: string[], fileName: string): DocKind | null {
  if (!entries.has('[Content_Types].xml')) return null;
  if (names.includes('word/document.xml')) return 'docx';
  if (names.includes('xl/workbook.xml')) return 'xlsx';
  if (names.includes('ppt/presentation.xml')) return 'pptx';
  const ext = fileName.toLowerCase().split('.').pop();
  return ext === 'docx' || ext === 'xlsx' || ext === 'pptx' ? ext : null;
}

export function readOffice(entries: Entries, names: string[]) {
  const rows: DocRow[] = [];
  const core = parse(text(entries.get('docProps/core.xml')));
  const app = parse(text(entries.get('docProps/app.xml')));
  const custom = parse(text(entries.get('docProps/custom.xml')));
  if (core) rows.push(...officeCore(core));
  if (app) rows.push(...officeApp(app));
  if (custom) rows.push(...officeCustom(custom));

  const people = new Set<string>();
  collect(text(entries.get('word/comments.xml')), /w:author="([^"]*)"/g, people);
  collect(text(entries.get('word/document.xml')), /w:author="([^"]*)"/g, people);
  collect(text(entries.get('word/people.xml')), /w15:author="([^"]*)"/g, people);
  for (const [name, data] of entries) {
    if (/^xl\/comments\d*\.xml$/.test(name)) collect(text(data), /<author>([^<]*)<\/author>/g, people);
  }
  collect(text(entries.get('xl/persons/person.xml')), /displayName="([^"]*)"/g, people);
  collect(text(entries.get('ppt/commentAuthors.xml')), /\sname="([^"]*)"/g, people);
  collect(text(entries.get('ppt/authors.xml')), /\sname="([^"]*)"/g, people);

  const appValue = (name: string) => {
    const value = Number(rows.find((row) => row.id === `app/${name}`)?.value);
    return Number.isFinite(value) && value > 0 ? value : null;
  };
  const sheetTags = text(entries.get('xl/workbook.xml')).match(/<sheet\s/g)?.length ?? 0;
  const slideParts = names.filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).length;
  return {
    rows,
    people: [...people],
    pages: names.includes('word/document.xml') ? appValue('Pages') : null,
    sheets: sheetTags || null,
    slides: slideParts || appValue('Slides'),
  };
}

/** Removes private (or all) document properties from docProps/*.xml in place. */
export function stripOffice(entries: Entries, mode: 'private' | 'all'): void {
  const edit = (part: string, drop: (el: Element) => boolean) => {
    const doc = parse(text(entries.get(part)));
    if (!doc) return;
    for (const el of elements(doc.documentElement)) if (mode === 'all' || drop(el)) el.remove();
    entries.set(part, serialise(doc));
  };
  edit('docProps/core.xml', (el) => CORE_PRIVATE.has(el.localName));
  edit('docProps/app.xml', (el) => appPrivate(el.localName, el.textContent?.trim() ?? ''));
  edit('docProps/custom.xml', (el) =>
    customPrivate(el.getAttribute('name') ?? '', el.firstElementChild?.textContent?.trim() ?? ''),
  );
}

/* ---------- OpenDocument ---------- */

const ODF_KINDS: Record<string, DocKind> = {
  'application/vnd.oasis.opendocument.text': 'odt',
  'application/vnd.oasis.opendocument.spreadsheet': 'ods',
  'application/vnd.oasis.opendocument.presentation': 'odp',
  'application/vnd.oasis.opendocument.graphics': 'odg',
};

/** ODF element names mapped onto the shared names used for Office files. */
const ODF_NAMES: Record<string, [string, DocGroup]> = {
  title: ['title', 'core'],
  subject: ['subject', 'core'],
  description: ['description', 'core'],
  keyword: ['keywords', 'core'],
  language: ['language', 'core'],
  'initial-creator': ['creator', 'core'],
  creator: ['lastModifiedBy', 'core'],
  'creation-date': ['created', 'core'],
  date: ['modified', 'core'],
  'print-date': ['lastPrinted', 'core'],
  'printed-by': ['printedBy', 'core'],
  generator: ['Application', 'app'],
  template: ['Template', 'app'],
  'editing-cycles': ['revision', 'core'],
  'editing-duration': ['TotalTime', 'app'],
};
const ODF_PRIVATE = new Set(['creator', 'lastModifiedBy', 'lastPrinted', 'printedBy']);
const ODF_STATS: Record<string, string> = {
  'page-count': 'Pages',
  'word-count': 'Words',
  'character-count': 'Characters',
  'paragraph-count': 'Paragraphs',
  'table-count': 'Tables',
  'image-count': 'Images',
  'object-count': 'Objects',
  'cell-count': 'Cells',
};
const XLINK = 'http://www.w3.org/1999/xlink';
const META = 'urn:oasis:names:tc:opendocument:xmlns:meta:1.0';

export function odfKind(entries: Entries): DocKind | null {
  const mime = text(entries.get('mimetype')).trim();
  return ODF_KINDS[mime] ?? null;
}

function odfMeta(doc: Document): Element | null {
  return doc.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:office:1.0', 'meta')[0] ?? null;
}

function odfRow(el: Element): DocRow[] {
  const local = el.localName;
  if (local === 'document-statistic') {
    return Array.from(el.attributes).flatMap((attr) => {
      const name = ODF_STATS[attr.localName];
      return name
        ? [{ id: `app/${name}`, group: 'app' as const, name, value: attr.value, private: false }]
        : [];
    });
  }
  if (local === 'user-defined') {
    const name = el.getAttributeNS(META, 'name') ?? el.getAttribute('meta:name') ?? '';
    const value = el.textContent?.trim() ?? '';
    return name
      ? [{ id: `custom/${name}`, group: 'custom' as const, name, value, private: customPrivate(name, value) }]
      : [];
  }
  const mapped = ODF_NAMES[local];
  if (!mapped) return [];
  const [name, group] = mapped;
  let value = el.textContent?.trim() ?? '';
  if (local === 'template')
    value = el.getAttributeNS(XLINK, 'href') ?? el.getAttributeNS(XLINK, 'title') ?? '';
  if (!value) return [];
  if (local.endsWith('date')) value = stamp(value);
  if (local === 'editing-duration') value = duration(isoMinutes(value) ?? Number.NaN) || value;
  const isPrivate = ODF_PRIVATE.has(name) || (name === 'Template' && PATH_LIKE.test(value));
  return [{ id: `${group}/${name}`, group, name, value, private: isPrivate }];
}

export function readOdf(entries: Entries, kind: DocKind) {
  const doc = parse(text(entries.get('meta.xml')));
  const meta = doc && odfMeta(doc);
  const rows = meta ? elements(meta).flatMap(odfRow) : [];
  const content = text(entries.get('content.xml'));
  const people = new Set<string>();
  collect(content, /<dc:creator>([^<]*)<\/dc:creator>/g, people);
  const stat = (name: string) => {
    const value = Number(rows.find((row) => row.name === name)?.value);
    return Number.isFinite(value) && value > 0 ? value : null;
  };
  const tables = content.match(/<table:table\s/g)?.length ?? 0;
  const pages = content.match(/<draw:page\s/g)?.length ?? 0;
  return {
    rows,
    people: [...people],
    pages: kind === 'odt' ? stat('Pages') : null,
    sheets: kind === 'ods' ? tables || null : null,
    slides: kind === 'odp' ? pages || null : null,
  };
}

/** Removes private (or all) entries from meta.xml in place. */
export function stripOdf(entries: Entries, mode: 'private' | 'all'): void {
  const doc = parse(text(entries.get('meta.xml')));
  const meta = doc && odfMeta(doc);
  if (!doc || !meta) return;
  for (const el of elements(meta)) {
    if (mode === 'all' || odfRow(el).some((row) => row.private)) el.remove();
  }
  entries.set('meta.xml', serialise(doc));
}
