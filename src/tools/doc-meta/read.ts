/** Detects a document's format and reads its metadata; cleans a copy on request. */

import { isZip, readZip, writeZip } from '@/lib/zip';
import { odfKind, officeKind, readOdf, readOffice, stripOdf, stripOffice, wantedPart } from './packages';
import { isPdf, readPdf, stripPdf } from './pdf';
import type { DocInfo, DocKind } from './types';

export class UnsupportedDocument extends Error {
  constructor(readonly reason: 'legacy' | 'unknown') {
    super(reason);
  }
}

const isLegacyOffice = (bytes: Uint8Array) =>
  bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;

export async function readDocument(bytes: Uint8Array, fileName: string): Promise<DocInfo> {
  if (isPdf(bytes)) {
    const pdf = readPdf(bytes);
    return {
      kind: 'pdf',
      rows: pdf.rows,
      pages: pdf.pages,
      sheets: null,
      slides: null,
      people: [],
      locked: pdf.locked,
    };
  }
  if (isLegacyOffice(bytes)) throw new UnsupportedDocument('legacy');
  if (!isZip(bytes)) throw new UnsupportedDocument('unknown');
  const { entries, names } = await readZip(bytes, wantedPart);
  const office = officeKind(entries, names, fileName);
  if (office) return { kind: office, ...readOffice(entries, names), locked: null };
  const odf = odfKind(entries);
  if (odf) return { kind: odf, ...readOdf(entries, odf), locked: null };
  throw new UnsupportedDocument('unknown');
}

export async function stripDocument(
  bytes: Uint8Array,
  kind: DocKind,
  mode: 'private' | 'all',
): Promise<Uint8Array | null> {
  if (kind === 'pdf') return stripPdf(bytes, mode);
  const { entries } = await readZip(bytes);
  if (kind === 'odt' || kind === 'ods' || kind === 'odp' || kind === 'odg') stripOdf(entries, mode);
  else stripOffice(entries, mode);
  return writeZip(entries);
}

export const MIME: Record<DocKind, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
  odg: 'application/vnd.oasis.opendocument.graphics',
  pdf: 'application/pdf',
};
