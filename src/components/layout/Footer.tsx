import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/ui/Icon';
import { AUTHOR_URL, CONTACT_EMAIL, REPO_URL } from '@/lib/site';

const textLink =
  'inline-flex h-[26px] items-center text-tx2 underline-offset-2 hover:text-ac hover:underline';
const iconLink =
  'inline-flex size-[26px] items-center justify-center rounded-[7px] text-tx2 hover:bg-sf2 hover:text-ac';

const EXTERNAL: { icon: IconName; href: string; label: 'email' | 'website' | 'github' }[] = [
  { icon: 'mail', href: `mailto:${CONTACT_EMAIL}`, label: 'email' },
  { icon: 'globe', href: AUTHOR_URL, label: 'website' },
  { icon: 'github', href: REPO_URL, label: 'github' },
];

/** One line: name, tagline, copyright and version on the left; documents and project links on the right. */
export function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="mx-auto w-full max-w-[1280px] px-4 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 border-t border-bd py-1 text-[12.5px] leading-[17px] text-mu max-md:flex-col max-md:items-start max-md:pb-[3px]">
        <p className="m-0">
          <span className="font-head font-bold text-tx">{t('app.name')}</span>
          {' · '}
          {t('footer.tagline')} {t('footer.copyright', { year: new Date().getFullYear() })}
          {' · '}
          <span className="font-mono text-[12px]">{__APP_VERSION__}</span>
        </p>
        <div className="flex flex-wrap items-center gap-x-4">
          <nav aria-label={t('footer.documents')} className="flex items-center gap-4">
            <Link to="/changelog" className={textLink}>
              {t('footer.changelog')}
            </Link>
            <Link to="/privacy" className={textLink}>
              {t('footer.privacy')}
            </Link>
            <Link to="/terms" className={textLink}>
              {t('footer.terms')}
            </Link>
          </nav>
          <nav aria-label={t('footer.links')} className="flex items-center gap-1">
            {EXTERNAL.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className={iconLink}
                aria-label={t(`footer.${link.label}`)}
                title={t(`footer.${link.label}`)}
                rel={link.href.startsWith('http') ? 'noopener' : undefined}
              >
                <Icon name={link.icon} size={16} />
              </a>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}
