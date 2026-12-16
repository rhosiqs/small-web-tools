import {
  createRootRoute,
  type ErrorComponentProps,
  Link,
  Outlet,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { Button } from '@/components/ui/Button';
import { ToastProvider } from '@/components/ui/Toast';
import { usePageTitle } from '@/lib/usePageTitle';
import { legacyHashTarget } from '@/shared/legacy';

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
  errorComponent: ToolCrashed,
});

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function RootLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isHome = pathname === '/';
  const [paletteOpen, setPaletteOpen] = useState(false);
  const openPalette = useCallback(() => setPaletteOpen(true), []);

  // Old links such as /#tool-qrcode never reach the server, so redirect them here.
  useEffect(() => {
    const target = legacyHashTarget(window.location.hash);
    if (target) void navigate({ href: target, replace: true });
  }, [navigate]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target))
        return;
      event.preventDefault();
      if (isHome) document.getElementById('tool-search')?.focus();
      else setPaletteOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isHome]);

  return (
    <ToastProvider>
      <a
        href="#main"
        className="sr-only z-50 rounded-[10px] bg-pr px-3 py-2 text-prf focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t('app.skip')}
      </a>
      <div className="flex min-h-dvh flex-col">
        <Header home={isHome} onSearch={isHome ? undefined : openPalette} />
        <Outlet />
        <Footer />
      </div>
      {!isHome && <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />}
    </ToastProvider>
  );
}

function NotFound() {
  const { t } = useTranslation();
  usePageTitle(t('app.notFound'));
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col items-start gap-4 px-4 py-12 sm:px-8"
    >
      <p className="m-0 text-[17px]">{t('app.notFound')}</p>
      <Link to="/" className="font-semibold text-ac underline underline-offset-2">
        {t('app.backHome')}
      </Link>
    </main>
  );
}

function ToolCrashed({ error }: ErrorComponentProps) {
  const { t } = useTranslation();
  if (import.meta.env.DEV) console.error(error);
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col items-start gap-4 px-4 py-12 sm:px-8"
    >
      <p className="m-0 text-[17px]">{t('app.crashed')}</p>
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => window.location.reload()}>
          {t('app.reload')}
        </Button>
        <Link
          to="/"
          className="inline-flex h-10 items-center px-3 font-semibold text-ac underline underline-offset-2"
        >
          {t('app.backHome')}
        </Link>
      </div>
    </main>
  );
}
