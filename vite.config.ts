import { execFileSync } from 'node:child_process';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { changelog } from './scripts/changelog.ts';
import { fontLicenses } from './scripts/font-licenses.ts';
import { routePreload } from './scripts/route-preload.ts';

function describe(...options: string[]): string {
  try {
    return execFileSync('git', ['describe', '--tags', '--match', 'v[0-9]*.[0-9]*.[0-9]*', ...options], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'dev';
  }
}

/** The footer shows the latest release, "v1.2.3", also when the build holds newer commits. */
const version = describe('--abbrev=0');
/** `<meta name="build">` names the exact commit: "v1.2.3-4-gabc1234" is 4 commits after v1.2.3. */
const buildId = (): Plugin => ({
  name: 'build-id',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { name: 'build', content: describe() }, injectTo: 'head' },
  ],
});

/** Licences of everything the site ships, linked from the Terms page. */
const LICENSES = 'third-party-licenses.txt';

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  resolve: {
    alias: { '@': new URL('./src', import.meta.url).pathname },
  },
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    buildId(),
    changelog(),
    routePreload(),
    fontLicenses(LICENSES),
  ],
  server: {
    // API routes run in the Worker: start it with `npm run dev:worker` (wrangler dev on port 8787).
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  build: {
    target: 'es2022',
    license: { fileName: LICENSES },
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        // Kept out of the entry chunk: Mermaid's drawing frame needs it but must not start the app.
        codeSplitting: { groups: [{ name: 'preload-helper', test: /vite\/preload-helper/ }] },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'worker/**/*.test.ts'],
    css: false,
  },
});
