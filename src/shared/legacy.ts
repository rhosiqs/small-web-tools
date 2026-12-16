// Maps every URL the previous site published to its page on the new site.
// Used by the Worker (301 for /home/... and /simple/... paths) and by the client
// (old #tool-xyz hash links never reach the server).

const LEGACY_TARGETS: Record<string, string> = {
  home: '/',
  qrcode: '/qr',
  barcode: '/qr?mode=barcode',
  qrbarcodescan: '/scan',
  password: '/password',
  pwstrength: '/password?mode=check',
  wheel: '/random',
  shuffle: '/random?mode=shuffle',
  markdown: '/markdown',
  'github-html': '/markdown?mode=github',
  'code-preview': '/markdown?mode=code',
  mermaid: '/mermaid',
  casing: '/text',
  slash: '/text?mode=slash',
  wc: '/words',
  ascii: '/encode?mode=hex',
  unicode: '/encode?mode=unicode',
  url: '/encode?mode=url',
  base: '/number',
  roman: '/number?from=roman',
  color: '/color',
  currency: '/currency',
  date: '/date',
  imgmeta: '/image-meta',
  docmeta: '/doc-meta',
  officemeta: '/doc-meta',
  audiometa: '/media',
  videometa: '/media',
  mediasplit: '/media?mode=split',
  'folder-analyzer': '/folder',
  'svg-png': '/svg-png',
  iplookup: '/ip',
  fontextractor: '/fonts',
  dna: '/dna',
  codon: '/codon',
  phred: '/phred',
  // Speed Test was dropped in the rebuild; its old links land on the home page.
  speedtest: '/',
  about: '/',
  privacy: '/privacy',
  terms: '/terms',
  security: '/privacy',
  license: '/terms',
};

const LEGACY_MODES = new Set([
  'all',
  'daily',
  'developer',
  'bioinformatics',
  'designer',
  'student',
  'simple',
]);

function targetForSlug(rawSlug: string | undefined): string {
  if (!rawSlug) return '/';
  let slug = rawSlug;
  try {
    slug = decodeURIComponent(rawSlug);
  } catch {
    // keep the raw value
  }
  slug = slug
    .trim()
    .toLowerCase()
    .replace(/^tool-/, '');
  return LEGACY_TARGETS[slug] ?? '/';
}

/** For a path the old site served (/home, /home/<mode>/<tool>, /simple/<tool>), the new path; else null. */
export function legacyPathTarget(pathname: string): string | null {
  const segments = pathname.split('/').filter(Boolean);
  const root = segments[0]?.toLowerCase();
  if (root === 'simple') return targetForSlug(segments[1]);
  if (root !== 'home') return null;
  const first = segments[1]?.toLowerCase();
  if (first && LEGACY_MODES.has(first)) return targetForSlug(segments[2]);
  return targetForSlug(segments[1]);
}

/** For an old hash link (#tool-qrcode), the new path; else null. */
export function legacyHashTarget(hash: string): string | null {
  const value = hash.replace(/^#/, '').trim();
  if (!value) return null;
  const slug = value.toLowerCase().replace(/^tool-/, '');
  if (!value.toLowerCase().startsWith('tool-') && !(slug in LEGACY_TARGETS)) return null;
  return targetForSlug(value);
}

export const LEGACY_SLUGS = Object.keys(LEGACY_TARGETS);
