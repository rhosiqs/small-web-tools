import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './i18n';
import './i18n/types';
import { routeTree } from './routeTree.gen';
import './styles/app.css';

const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

// Chinese glyphs come in about a hundred small files, so their @font-face rules outweigh all other CSS
// together. Loading them after the first page is drawn keeps them from holding it up; until then
// Chinese text shows in the system font, as `font-display: swap` already does while glyphs download.
const stopWaiting = router.subscribe('onRendered', () => {
  stopWaiting();
  void import('@fontsource-variable/noto-sans-tc/index.css');
});

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
}
