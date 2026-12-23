import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryTile } from '@/components/ui/CategoryTile';
import { Icon } from '@/components/ui/Icon';
import { type TabOption, Tabs } from '@/components/ui/Tabs';
import { cn } from '@/lib/cn';
import { useFavourites } from '@/lib/personal';
import { usePageTitle } from '@/lib/usePageTitle';
import { getTool, type ToolId } from '@/tools/registry';

interface ToolPageProps<T extends string> {
  id: ToolId;
  children: ReactNode;
  tabs?: readonly TabOption<T>[];
  tab?: T;
  onTab?: (value: T) => void;
  /**
   * Desktop: the tool takes exactly the window height left by the header and footer, so the page
   * does not scroll. The child that absorbs the space needs `lg:grow lg:basis-0` and a `lg:min-h-*`.
   */
  fill?: boolean;
  className?: string;
}

function PrivacyPill({ runs }: { runs: 'local' | 'server' | 'mixed' }) {
  const { t } = useTranslation();
  const pill =
    'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap';
  return (
    <span className="flex items-center gap-1.5 max-sm:hidden">
      {runs !== 'server' && (
        <span className={cn(pill, 'bg-ok-bg text-ok')}>
          <Icon name="lock" size={13} />
          {t('tool.runsLocal')}
        </span>
      )}
      {runs !== 'local' && (
        <span className={cn(pill, 'bg-warn-bg text-warn')}>
          <Icon name="cloud" size={13} />
          {runs === 'mixed' ? t('tool.liveRatesServer') : t('tool.usesServer')}
        </span>
      )}
    </span>
  );
}

/** The shared tool frame: one title row, optional mode tabs, then the tool. */
export function ToolPage<T extends string>({
  id,
  children,
  tabs,
  tab,
  onTab,
  fill,
  className,
}: ToolPageProps<T>) {
  const { t } = useTranslation();
  const tool = getTool(id);
  const { isFavourite, toggle } = useFavourites();
  const title = t(`tools.${id}.name`);
  usePageTitle(title);
  if (!tool) return null;
  const fav = isFavourite(id);
  const body = cn('flex flex-col gap-4', fill && 'lg:grow', className);
  return (
    <main
      id="main"
      className={cn(
        'mx-auto w-full max-w-[1280px] flex-1 px-4 pb-10 sm:px-8',
        fill && 'lg:flex lg:flex-col lg:pb-3',
      )}
    >
      <div className="flex items-center gap-2.5 pt-3.5 pb-3">
        <Link
          to="/"
          aria-label={t('tool.back')}
          title={t('tool.back')}
          className="-ml-2 flex size-10 items-center justify-center rounded-[10px] text-mu hover:bg-sf2 hover:text-tx"
        >
          <Icon name="back" size={20} />
        </Link>
        <CategoryTile category={tool.category} icon={tool.icon} size="md" />
        <h1 className="m-0 min-w-0 truncate font-head text-[20px] leading-tight font-extrabold tracking-[-0.02em] sm:text-[24px]">
          {title}
        </h1>
        <PrivacyPill runs={tool.runs} />
        <span className="flex-1" />
        <button
          type="button"
          aria-pressed={fav}
          aria-label={fav ? t('tool.removeFav') : t('tool.addFav')}
          title={fav ? t('tool.removeFav') : t('tool.addFav')}
          onClick={() => toggle(id)}
          className={cn(
            'flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-bd2 bg-sf hover:bg-sf2',
            fav ? 'text-ac' : 'text-tx',
          )}
        >
          <Icon name={fav ? 'starFill' : 'star'} size={19} />
        </button>
      </div>
      {tabs && tab && onTab && (
        <Tabs
          value={tab}
          options={tabs}
          onChange={onTab}
          label={t('tool.modes')}
          idPrefix={id}
          className="mb-4"
        />
      )}
      {tabs && tab ? (
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`} className={body}>
          {children}
        </div>
      ) : (
        <div className={body}>{children}</div>
      )}
    </main>
  );
}
