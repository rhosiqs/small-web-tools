import { execSync } from 'node:child_process';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { changelog } from './scripts/changelog.ts';
import { fontLicenses } from './scripts/font-licenses.ts';
import { routePreload } from './scripts/route-preload.ts';

function appVersion(): string {
  if (process.env.APP_VERSION) return process.env.APP_VERSION;
  try {
    // Exactly "v1.2.3" on a release tag; "v1.2.3-4-gabc1234" for commits after it.
    return execSync('git describe --tags --match "v[0-9]*.[0-9]*.[0-9]*"', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    return 'dev';
  }
}

/** Licences of everything the site ships, linked from the Terms page. */
const LICENSES = 'third-party-licenses.txt';

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
  },
  resolve: {
    alias: { '@': new URL('./src', import.meta.url).pathname },
  },
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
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
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'worker/**/*.test.ts'],
    css: false,
  },
});
