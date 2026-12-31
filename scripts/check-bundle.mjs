// Run after `vite build`. Fails when what every visitor downloads first grows past its budget,
// or when the built page would contact another host on load (fonts must be self-hosted).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = 'dist';
const KB = 1024;
// Budgets in gzip bytes for files the home page loads before any tool, and raw bytes for any lazy chunk.
const BUDGET = { entryJs: 150 * KB, entryCss: 25 * KB, lazyChunk: 1600 * KB };

const errors = [];
const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const entry = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
const gz = (file) => gzipSync(readFileSync(join(DIST, file))).length;
const sum = (ext) => entry.filter((f) => f.endsWith(ext)).reduce((total, f) => total + gz(f), 0);
const js = sum('.js');
const css = sum('.css');
if (js > BUDGET.entryJs)
  errors.push(`entry JS is ${(js / KB).toFixed(1)} KB gzip, budget ${BUDGET.entryJs / KB} KB`);
if (css > BUDGET.entryCss)
  errors.push(`entry CSS is ${(css / KB).toFixed(1)} KB gzip, budget ${BUDGET.entryCss / KB} KB`);

for (const name of readdirSync(join(DIST, 'assets'))) {
  const size = statSync(join(DIST, 'assets', name)).size;
  if (name.endsWith('.js') && size > BUDGET.lazyChunk) errors.push(`${name} is ${(size / KB).toFixed(0)} KB`);
}

const outside = [...html.matchAll(/(?:src|href)="(https?:)?\/\/[^"]+"/g)].map((m) => m[0]);
if (outside.length) errors.push(`index.html loads from other hosts: ${outside.join(', ')}`);
for (const name of readdirSync(join(DIST, 'assets'))) {
  if (!name.endsWith('.css')) continue;
  if (/url\(\s*['"]?https?:/.test(readFileSync(join(DIST, 'assets', name), 'utf8')))
    errors.push(`${name} loads a file from another host`);
}

// Mermaid's drawing frame loads the engine chunk on its own; an import of the entry would start the app there.
const engine = readdirSync(join(DIST, 'assets')).find((name) => /^engine-.+\.js$/.test(name));
if (!engine) errors.push('no engine chunk for the Mermaid drawing frame');
const reached = new Set(engine ? [engine] : []);
for (const name of reached) {
  const code = readFileSync(join(DIST, 'assets', name), 'utf8');
  for (const [, file] of code.matchAll(/(?:from|import)\s*\(?\s*["'`]\.\/([^"'`]+\.js)["'`]/g))
    reached.add(file);
}
if ([...reached].some((name) => entry.includes(`/assets/${name}`) && name.startsWith('index-')))
  errors.push('the Mermaid engine imports the entry chunk, which would start the app in its frame');

// The per-page preload hints (scripts/route-preload.ts) must cover every page and name real files.
const pages = readdirSync('src/routes').filter((name) => name.endsWith('.tsx') && !name.startsWith('__'));
const hints = [...readFileSync(join(DIST, '_headers'), 'utf8').matchAll(/^ {2}Link: (.+)$/gm)];
if (hints.length !== pages.length)
  errors.push(`_headers preloads chunks for ${hints.length} of ${pages.length} pages`);
for (const file of new Set(hints.flatMap(([, line]) => [...line.matchAll(/<([^>]+)>/g)].map((m) => m[1]))))
  if (!existsSync(join(DIST, file))) errors.push(`_headers preloads ${file}, which does not exist`);

if (errors.length) {
  console.error(`Bundle check failed:\n${errors.map((e) => `  ${e}`).join('\n')}`);
  process.exit(1);
}
console.log(
  `Bundle check passed: entry JS ${(js / KB).toFixed(1)} KB, CSS ${(css / KB).toFixed(1)} KB gzip.`,
);
