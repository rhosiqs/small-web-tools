import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { currentLang, setLang } from '@/i18n';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/theme';
import { Logo } from './Logo';

const headerButton =
  'inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-bd2 bg-sf px-3 text-[14px] font-medium text-tx hover:bg-sf2';

export function Header({ onSearch, home = false }: { onSearch?: () => void; home?: boolean }) {
  const { t } = useTranslation();
  const { theme, toggle } = useTheme();
  const lang = currentLang();
  return (
    <header
      className={cn(
        'sticky top-0 z-30 border-b border-bd bg-bg/95 backdrop-blur supports-[backdrop-filter]:bg-bg/85',
        home ? 'h-16' : 'h-14',
      )}
    >
      <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-8">
        <Link to="/" className="flex items-center gap-2.5 text-tx no-underline" aria-label={t('app.home')}>
          <Logo size={home ? 32 : 30} />
          <span className={cn('font-head text-[16px] font-bold', !home && 'max-sm:hidden')}>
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
              <Icon name="search" size={18} />
              <span className="w-32 text-left max-sm:hidden">{t('header.searchTools')}</span>
              <kbd className="rounded-[6px] border border-bd2 px-1.5 font-mono text-[12px] max-sm:hidden">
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
            <Icon name="lang" size={18} />
            <span className="max-sm:hidden" lang={lang === 'en' ? 'zh-TW' : 'en'}>
              {t('header.otherLang')}
            </span>
          </button>
          <button
            type="button"
            className={cn(headerButton, 'w-10 px-0')}
            aria-label={theme === 'dark' ? t('header.themeToLight') : t('header.themeToDark')}
            title={theme === 'dark' ? t('header.themeToLight') : t('header.themeToDark')}
            onClick={toggle}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
          </button>
        </div>
      </div>
    </header>
  );
}
