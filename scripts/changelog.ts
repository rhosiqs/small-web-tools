import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

export interface Changes {
  en: string[];
  'zh-TW'?: string[];
}
export interface Release {
  tag: string;
  /** ISO day. */
  date: string;
  changes: Changes;
}

const MODULE = 'virtual:changelog';
const DIR = 'changelog';
/** The day a release came out where the maintainer lives, which is what the tags recorded so far use. */
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' });

const git = (...args: string[]) =>
  execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    .split('\n')
    .filter(Boolean);

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

/** Files added to changelog/ between two releases, as the changes they describe. */
function describedChanges(previous: string | undefined, tag: string): Changes {
  const at = (ref: string) => git('ls-tree', '--name-only', ref, `${DIR}/`);
  const before = new Set(previous ? at(previous) : []);
  const added = at(tag)
    // The current text is used, so a mistake can still be corrected after the release.
    .filter((path) => !before.has(path) && path !== `${DIR}/history.json` && existsSync(path))
    .map(readJson);
  return { en: added.map((entry) => entry.en), 'zh-TW': added.map((entry) => entry['zh-TW']) };
}

/** Every version tag on GitHub, newest first, with what changed in it. */
function releases(): Release[] {
  let tags: string[];
  try {
    tags = git(
      '-c',
      'versionsort.suffix=-',
      'for-each-ref',
      '--sort=-version:refname',
      '--format=%(refname:short) %(creatordate:unix)',
      'refs/tags/v[0-9]*',
    );
  } catch {
    return []; // Not a git checkout, such as a downloaded archive.
  }
  const history: Record<string, Changes> = readJson(`${DIR}/history.json`);
  return tags.map((line, index) => {
    const [tag = '', time] = line.split(' ');
    const previous = tags[index + 1]?.split(' ')[0];
    let changes = history[tag] ?? describedChanges(previous, tag);
    // Nothing written for this release: list its merged pull requests, as GitHub's own notes do.
    if (!changes.en.length) {
      const range = previous ? `${previous}..${tag}` : tag;
      const titles = git('log', '--no-merges', '--format=%s', range);
      changes = { en: titles.map((title) => title.replace(/ \(#\d+\)$/, '')) };
    }
    return { tag, date: DAY.format(new Date(Number(time) * 1000)), changes };
  });
}

/**
 * `virtual:changelog` holds the releases of this repository as they are when the site is built. A new
 * tag starts a build, so the Changelog page follows GitHub without the visitor's browser contacting it.
 */
export function changelog(): Plugin {
  return {
    name: 'changelog',
    resolveId: (id) => (id === MODULE ? `\0${MODULE}` : undefined),
    load: (id) => (id === `\0${MODULE}` ? `export default ${JSON.stringify(releases())}` : undefined),
  };
}
