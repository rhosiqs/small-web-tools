import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { usePageTitle } from '@/lib/usePageTitle';

/** Frame for the site's own pages (privacy, terms): the tool title row without tile, pill or star. */
export function DocPage({ title, meta, children }: { title: string; meta: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  usePageTitle(title);
  return (
    <main id="main" className="mx-auto w-full max-w-[1280px] flex-1 px-4 pb-10 sm:px-8">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-3.5 pb-3">
        <Link
          to="/"
          aria-label={t('tool.back')}
          title={t('tool.back')}
          className="-ml-2 flex size-10 items-center justify-center rounded-[10px] text-mu hover:bg-sf2 hover:text-tx"
        >
          <Icon name="back" size={20} />
        </Link>
        <h1 className="m-0 font-head text-[20px] leading-tight font-extrabold tracking-[-0.02em] sm:text-[24px]">
          {title}
        </h1>
        <span className="text-[13px] text-mu">{meta}</span>
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </main>
  );
}

/** Long dates in the reader's language, from an ISO day. */
export function useLongDate(iso: string): string {
  const { i18n } = useTranslation();
  return new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

export const textLink = 'text-tx underline underline-offset-2 hover:text-ac';

/** An outside or mailto link for <Trans> slots; Trans fills in the children. */
export function TextLink({ href, children }: { href: string; children?: ReactNode }) {
  return (
    <a href={href} className={textLink} rel={href.startsWith('http') ? 'noopener' : undefined}>
      {children}
    </a>
  );
}
