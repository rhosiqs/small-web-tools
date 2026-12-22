import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin, Rolldown } from 'vite';

/** Cloudflare ignores `_headers` lines longer than this. */
const MAX_LINE = 2000;

/**
 * Each page's code sits in chunks the browser only finds out about once the entry script has
 * downloaded and run. This adds a Link header per page to dist/_headers naming those chunks, so they
 * download alongside the entry and a first visit saves one round trip. They are only hints: without
 * them pages load the same files, later.
 */
export function routePreload(): Plugin {
  return {
    name: 'route-preload',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
      const withImports = (file: string, found = new Set<string>()) => {
        const chunk = bundle[file];
        if (found.has(file) || chunk?.type !== 'chunk') return found;
        found.add(file);
        for (const imported of chunk.imports) withImports(imported, found);
        return found;
      };
      const loaded = new Set(
        chunks.filter((chunk) => chunk.isEntry).flatMap((c) => [...withImports(c.fileName)]),
      );

      const rules = chunks.flatMap((chunk) => {
        const route = /\/src\/routes\/([\w-]+)\.tsx\?/.exec(chunk.facadeModuleId ?? '')?.[1];
        if (!route) return [];
        const files = [...withImports(chunk.fileName)].filter((file) => !loaded.has(file));
        const styles = files.flatMap((file) => [
          ...((bundle[file] as Rolldown.OutputChunk).viteMetadata?.importedCss ?? []),
        ]);
        const links = [
          ...files.map((file) => `</${file}>; rel=modulepreload`),
          ...styles.map((file) => `</${file}>; rel=preload; as=style; crossorigin`),
        ];
        const line = () => `  Link: ${links.join(', ')}`;
        while (line().length > MAX_LINE) links.pop();
        return [`\n/${route === 'index' ? '' : route}\n${line()}\n`];
      });
      if (!rules.length) this.error('found no route chunks to preload');
      appendFileSync(join(dir ?? 'dist', '_headers'), rules.join(''));
    },
  };
}
