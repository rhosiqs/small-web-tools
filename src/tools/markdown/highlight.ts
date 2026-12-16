/** Syntax highlighting with Shiki, loaded on first use with only the grammars a document needs. */
import type { HighlighterCore, ThemedToken } from 'shiki/core';

const LOADERS = {
  bash: () => import('shiki/langs/bash.mjs'),
  c: () => import('shiki/langs/c.mjs'),
  cpp: () => import('shiki/langs/cpp.mjs'),
  csharp: () => import('shiki/langs/csharp.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  diff: () => import('shiki/langs/diff.mjs'),
  docker: () => import('shiki/langs/docker.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  java: () => import('shiki/langs/java.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  kotlin: () => import('shiki/langs/kotlin.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'),
  php: () => import('shiki/langs/php.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  r: () => import('shiki/langs/r.mjs'),
  ruby: () => import('shiki/langs/ruby.mjs'),
  rust: () => import('shiki/langs/rust.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  swift: () => import('shiki/langs/swift.mjs'),
  toml: () => import('shiki/langs/toml.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  typescript: () => import('shiki/langs/typescript.mjs'),
  xml: () => import('shiki/langs/xml.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
} as const;

export type Language = keyof typeof LOADERS;
export const LANGUAGES = Object.keys(LOADERS) as Language[];

/** Display names for the language picker. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  bash: 'Bash / Shell',
  c: 'C',
  cpp: 'C++',
  csharp: 'C#',
  css: 'CSS',
  diff: 'Diff',
  docker: 'Dockerfile',
  go: 'Go',
  html: 'HTML',
  java: 'Java',
  javascript: 'JavaScript',
  json: 'JSON',
  jsx: 'JSX',
  kotlin: 'Kotlin',
  markdown: 'Markdown',
  php: 'PHP',
  python: 'Python',
  r: 'R',
  ruby: 'Ruby',
  rust: 'Rust',
  sql: 'SQL',
  swift: 'Swift',
  toml: 'TOML',
  tsx: 'TSX',
  typescript: 'TypeScript',
  xml: 'XML',
  yaml: 'YAML',
};

const ALIASES: Record<string, Language> = {
  sh: 'bash',
  shell: 'bash',
  shellscript: 'bash',
  zsh: 'bash',
  console: 'bash',
  'c++': 'cpp',
  cs: 'csharp',
  'c#': 'csharp',
  dockerfile: 'docker',
  golang: 'go',
  htm: 'html',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsonc: 'json',
  kt: 'kotlin',
  md: 'markdown',
  py: 'python',
  rb: 'ruby',
  rs: 'rust',
  ts: 'typescript',
  mts: 'typescript',
  svg: 'xml',
  yml: 'yaml',
};

/** Map a fence name or alias to a supported language, or null for plain text. */
export function resolveLanguage(name: string): Language | null {
  const key = name.trim().toLowerCase();
  if (key in LOADERS) return key as Language;
  return ALIASES[key] ?? null;
}

/** File extension used for a window title default. */
export const EXTENSIONS: Record<Language, string> = {
  bash: 'sh',
  c: 'c',
  cpp: 'cpp',
  csharp: 'cs',
  css: 'css',
  diff: 'diff',
  docker: 'Dockerfile',
  go: 'go',
  html: 'html',
  java: 'java',
  javascript: 'js',
  json: 'json',
  jsx: 'jsx',
  kotlin: 'kt',
  markdown: 'md',
  php: 'php',
  python: 'py',
  r: 'R',
  ruby: 'rb',
  rust: 'rs',
  sql: 'sql',
  swift: 'swift',
  toml: 'toml',
  tsx: 'tsx',
  typescript: 'ts',
  xml: 'xml',
  yaml: 'yaml',
};

/** A small, explainable guess for pasted code. Wrong guesses are cheap: the picker fixes them. */
export function guessLanguage(code: string): Language | null {
  const text = code.trim();
  if (!text) return null;
  if (/^[[{]/.test(text)) {
    try {
      JSON.parse(text);
      return 'json';
    } catch {
      // not JSON
    }
  }
  if (/^<\?php/.test(text)) return 'php';
  if (/^<(!doctype|html|div|body|head|section|p|span|a|ul|table)\b/i.test(text)) return 'html';
  if (/^<\?xml|^<svg\b/i.test(text)) return 'xml';
  if (/^(diff --git|--- |\+\+\+ |@@ )/m.test(text) && /^[+-]/m.test(text)) return 'diff';
  if (/^FROM\s+\S+/m.test(text) && /^(RUN|COPY|CMD|WORKDIR)\s/m.test(text)) return 'docker';
  if (
    /^#!.*\b(ba|z)?sh\b/.test(text) ||
    /^\s*(\$ )?(npm|npx|pnpm|yarn|git|cd|curl|sudo|apt|brew|echo)\s|^\s*export [A-Z_]+=/m.test(text)
  )
    return 'bash';
  if (/^\s*(def |class \w+(\(.*\))?:|import \w+$|from \w+(\.\w+)* import )/m.test(text)) return 'python';
  if (/^\s*(fn |let mut |use std::|impl )/m.test(text)) return 'rust';
  if (/^\s*(package main|func \w+\(|import \()/m.test(text)) return 'go';
  if (/^\s*(public (static )?(class|void)|import java\.)/m.test(text)) return 'java';
  if (/^\s*#include\s*</m.test(text)) return /\bstd::|cout|template\s*</.test(text) ? 'cpp' : 'c';
  if (/^\s*(SELECT|INSERT INTO|UPDATE|CREATE TABLE|DELETE FROM)\b/im.test(text)) return 'sql';
  if (/^[\w.-]+:\s*(\S.*)?$/m.test(text) && !/[;{}()]/.test(text)) return 'yaml';
  if (/^\s*[.#]?[\w-]+(\s*[,>+~]\s*[.#]?[\w-]+)*\s*\{[^}]*:[^}]*\}/m.test(text) && !/=>|function/.test(text))
    return 'css';
  if (/:\s*(string|number|boolean)\b|\binterface \w+|\btype \w+\s*=|\bas const\b|<\w+>\(/.test(text)) {
    return /<[A-Z]\w*[\s/>]/.test(text) ? 'tsx' : 'typescript';
  }
  if (/\b(const|let|var|function|=>|console\.log|import .* from)\b/.test(text)) {
    return /return\s*\(?\s*<\w/.test(text) ? 'jsx' : 'javascript';
  }
  return null;
}

export type Token = Pick<ThemedToken, 'content'> & { light?: string; dark?: string; fontStyle?: number };

let highlighter: Promise<HighlighterCore> | null = null;

function getHighlighter(): Promise<HighlighterCore> {
  highlighter ??= Promise.all([
    import('shiki/core'),
    import('shiki/engine/javascript'),
    import('shiki/themes/github-light.mjs'),
    import('shiki/themes/github-dark.mjs'),
  ]).then(([core, engine, light, dark]) =>
    core.createHighlighterCore({
      themes: [light.default, dark.default],
      langs: [],
      engine: engine.createJavaScriptRegexEngine(),
    }),
  );
  return highlighter;
}

/** Tokens per line with both light and dark colours, so the theme can switch without re-highlighting. */
export async function highlight(code: string, language: Language | null): Promise<Token[][]> {
  if (!language) return code.split('\n').map((line) => [{ content: line }]);
  const shiki = await getHighlighter();
  if (!shiki.getLoadedLanguages().includes(language)) {
    await shiki.loadLanguage((await LOADERS[language]()).default);
  }
  const lines = shiki.codeToTokensWithThemes(code, {
    lang: language,
    themes: { light: 'github-light', dark: 'github-dark' },
  });
  return lines.map((line) =>
    line.map((token) => ({
      content: token.content,
      light: token.variants.light?.color,
      dark: token.variants.dark?.color,
      fontStyle: token.variants.light?.fontStyle,
    })),
  );
}
