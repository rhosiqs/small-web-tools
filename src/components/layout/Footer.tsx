import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

export const REPO_URL = 'https://github.com/rhosiqs/small-web-tools';

export function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="mx-auto w-full max-w-[1280px] px-4 sm:px-8">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-bd py-6 text-[14px] text-mu">
        <Link to="/privacy" className="text-tx2 underline-offset-2 hover:underline">
          {t('footer.privacy')}
        </Link>
        <Link to="/terms" className="text-tx2 underline-offset-2 hover:underline">
          {t('footer.terms')}
        </Link>
        <a href={REPO_URL} className="text-tx2 underline-offset-2 hover:underline" rel="noopener">
          {t('footer.github')}
        </a>
        <span className="ml-auto font-mono text-[13px]">{__APP_VERSION__}</span>
      </div>
    </footer>
  );
}
