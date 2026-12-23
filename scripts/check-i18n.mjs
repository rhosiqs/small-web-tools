// Checks every string table pair (English source, zh-TW translation):
//   - both files exist and have exactly the same keys (plural suffixes included)
//   - no empty strings
//   - the same {{placeholders}} and <tags> on both sides
//   - zh-TW uses full-width punctuation next to Chinese characters
// and does the same for the changelog entries in changelog/,
// and flags English text written straight into JSX instead of going through t().
// Run with: npm run check:i18n  (Node 22.18+ strips the TypeScript types itself.)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const errors = [];
const fail = (where, message) => errors.push(`${where}: ${message}`);

const tables = [['src/i18n/common', 'common']];
for (const root of ['src/tools', 'src/pages']) {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const dir = join(root, entry.name, 'i18n');
    if (entry.isDirectory() && existsSync(dir)) tables.push([dir, entry.name]);
  }
}

const load = async (file) => (await import(pathToFileURL(file).href)).default;

function flatten(value, prefix = '', out = new Map()) {
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof child === 'string') out.set(path, child);
    else if (child && typeof child === 'object') flatten(child, path, out);
    else out.set(path, child);
  }
  return out;
}

const tokens = (text) =>
  [...text.matchAll(/\{\{\s*([\w.]+)[^}]*\}\}|<\/?([\w-]+)\s*\/?>/g)].map((m) => m[1] ?? `<${m[2]}>`).sort();

const CJK = '\\u3400-\\u9fff\\uf900-\\ufaff';
// Half-width punctuation touching a Chinese character, e.g. "檔案,資料" or "(預設)".
const HALF_WIDTH = new RegExp(`[${CJK}][,;:!?()]|[,;:!?()][${CJK}]`);

for (const [dir, ns] of tables) {
  const enFile = join(dir, 'en.ts');
  const zhFile = join(dir, 'zh-TW.ts');
  if (!existsSync(enFile) || !existsSync(zhFile)) {
    fail(dir, 'needs both en.ts and zh-TW.ts');
    continue;
  }
  const en = flatten(await load(enFile));
  const zh = flatten(await load(zhFile));
  for (const key of en.keys()) if (!zh.has(key)) fail(ns, `zh-TW is missing "${key}"`);
  for (const key of zh.keys()) if (!en.has(key)) fail(ns, `zh-TW has "${key}", which English does not`);
  for (const [key, text] of en) {
    const other = zh.get(key);
    if (typeof text !== 'string' || text.trim() === '') fail(ns, `English "${key}" is empty or not a string`);
    if (typeof other !== 'string') continue;
    if (other === '' && text !== '') fail(ns, `zh-TW "${key}" is empty`);
    // Plural keys may drop {{count}} in one language ("one item" / "一項").
    const a = tokens(text).filter((t) => t !== 'count');
    const b = tokens(other).filter((t) => t !== 'count');
    if (a.join() !== b.join()) fail(ns, `"${key}" placeholders differ: en [${a}] vs zh-TW [${b}]`);
    if (HALF_WIDTH.test(other.replace(/\{\{[^}]*\}\}|<[^>]*>/g, ''))) {
      fail(ns, `zh-TW "${key}" uses half-width punctuation next to Chinese: ${other}`);
    }
  }
}

// Literal English between JSX tags, e.g. <span>Copy</span>. Allowed: symbols, numbers, and
// lines marked with "i18n-ignore" (brand names, file formats).
const jsxText = /(?<![=-])>\s*([A-Za-z][A-Za-z ]*[a-z][A-Za-z .,'!?]*)\s*</;
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'i18n' ? [] : walk(path);
    return path.endsWith('.tsx') && !path.endsWith('.test.tsx') ? [path] : [];
  });
for (const file of walk('src')) {
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      if (line.includes('i18n-ignore') || line.trim().startsWith('//') || line.trim().startsWith('*')) return;
      const match = jsxText.exec(line);
      if (match) fail(`${relative('.', file)}:${index + 1}`, `untranslated text "${match[1].trim()}"`);
    });
}

// The changelog keeps both languages side by side in JSON: one file per change, plus history.json.
const CHANGELOG = 'changelog';
const checkPair = (where, en, zh) => {
  if (typeof en !== 'string' || !en.trim()) fail(where, 'needs an "en" text');
  if (typeof zh !== 'string' || !zh.trim()) fail(where, 'needs a "zh-TW" text');
  else if (HALF_WIDTH.test(zh)) fail(where, `half-width punctuation next to Chinese: ${zh}`);
};
for (const name of readdirSync(CHANGELOG)) {
  const file = join(CHANGELOG, name);
  const entry = JSON.parse(readFileSync(file, 'utf8'));
  if (name !== 'history.json') {
    checkPair(file, entry.en, entry['zh-TW']);
    continue;
  }
  for (const [tag, { en, 'zh-TW': zh }] of Object.entries(entry))
    for (let index = 0; index < Math.max(en.length, zh.length); index += 1)
      checkPair(`${file} ${tag} #${index + 1}`, en[index], zh[index]);
}

if (errors.length) {
  console.error(`i18n check failed (${errors.length}):\n${errors.map((e) => `  ${e}`).join('\n')}`);
  process.exit(1);
}
console.log(`i18n check passed: ${tables.length} string tables, en and zh-TW in step.`);
