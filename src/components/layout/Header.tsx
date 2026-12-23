import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { currentLang, setLang } from '@/i18n';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/theme';
import { ClearData } from './ClearData';
import { Logo } from './Logo';

// The buttons look 28px high, but `after` stretches what can be tapped over the whole bar and half the gaps.
const headerButton =
  "relative inline-flex h-[28px] cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-bd2 bg-sf px-2.5 text-[13px] font-medium text-tx after:absolute after:-inset-[4px] after:content-[''] hover:bg-sf2 focus-visible:outline-offset-1";

/** The same slim bar on every page (`--header` in app.css); tool pages add the search button. */
export function Header({ onSearch }: { onSearch?: () => void }) {
  const { t } = useTranslation();
  const { theme, toggle } = useTheme();
  const lang = currentLang();
  return (
    <header className="sticky top-0 z-30 h-(--header) border-b border-bd bg-bg">
      <div className="relative mx-auto flex h-full max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-8">
        <Link
          to="/"
          className="flex h-full items-center gap-2 text-tx no-underline focus-visible:-outline-offset-2"
          aria-label={t('app.home')}
        >
          <Logo size={22} />
          {/* On the narrowest phones the buttons need the room; the logo stays. */}
          <span
            className={cn(
              'font-head text-[15px] font-bold whitespace-nowrap',
              onSearch ? 'max-[379px]:hidden' : 'max-[335px]:hidden',
            )}
          >
            {t('app.name')}
          </span>
        </Link>
        <div className="flex items-center gap-1.5">
          {onSearch && (
            <button
              type="button"
              onClick={onSearch}
              aria-label={t('header.searchTools')}
              className={cn(headerButton, 'font-normal text-mu max-sm:w-10 max-sm:px-0')}
            >
              <Icon name="search" size={16} />
              <span className="w-32 text-left max-sm:hidden">{t('header.searchTools')}</span>
              <kbd className="rounded-[6px] border border-bd2 px-1.5 font-mono text-[11px] leading-4 max-sm:hidden">
                /
              </kbd>
            </button>
          )}
          <button
            type="button"
            className={cn(headerButton, 'max-sm:w-10 max-sm:px-0')}
            aria-label={t('header.switchLang')}
            title={t('header.switchLang')}
            onClick={() => setLang(lang === 'en' ? 'zh-TW' : 'en')}
          >
            <Icon name="lang" size={16} />
            <span className="max-sm:hidden" lang={lang === 'en' ? 'zh-TW' : 'en'}>
              {t('header.otherLang')}
            </span>
          </button>
          <ClearData className={cn(headerButton, 'w-10 px-0')} />
          <button
            type="button"
            className={cn(headerButton, 'w-10 px-0')}
            aria-label={theme === 'dark' ? t('header.themeToLight') : t('header.themeToDark')}
            title={theme === 'dark' ? t('header.themeToLight') : t('header.themeToDark')}
            onClick={toggle}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
