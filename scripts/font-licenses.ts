import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Vite lists the licences of bundled scripts (`build.license`). Fonts come in through CSS, which it
 * does not look at, so this adds theirs to the same file.
 */
export function fontLicenses(fileName: string): Plugin {
  return {
    name: 'font-licenses',
    apply: 'build',
    writeBundle({ dir }) {
      const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
      const fonts = Object.keys(dependencies).filter((name) => name.startsWith('@fontsource'));
      const sections = fonts.map((name) => {
        const folder = join('node_modules', name);
        const { version, license } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
        const text = readFileSync(join(folder, 'LICENSE'), 'utf8').trim();
        return `\n## ${name} - ${version} (${license})\n\n${text}\n`;
      });
      appendFileSync(join(dir ?? 'dist', fileName), sections.join(''));
    },
  };
}
