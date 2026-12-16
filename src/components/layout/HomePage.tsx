import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryTile } from '@/components/ui/CategoryTile';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/cn';
import { useFavourites, useRecent } from '@/lib/personal';
import { searchTools } from '@/lib/search';
import { usePageTitle } from '@/lib/usePageTitle';
import {
  CATEGORIES,
  CATEGORY_ICON,
  type CategoryId,
  getTool,
  TOOLS,
  type ToolDef,
  type ToolId,
} from '@/tools/registry';

type Filter = 'all' | CategoryId;

export function HomePage() {
  const { t } = useTranslation();
  usePageTitle();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const { favourites, isFavourite, toggle } = useFavourites();
  const { recent } = useRecent();

  const searching = query.trim().length > 0;
  const list = useMemo(() => {
    const base = searching ? searchTools(query) : ([...TOOLS] as ToolDef[]);
    return filter === 'all' ? base : base.filter((tool) => tool.category === filter);
  }, [query, filter, searching]);

  const recentOnly = recent.filter((id) => !favourites.includes(id)).slice(0, 4);
  const showPersonal = !searching && filter === 'all' && (favourites.length > 0 || recentOnly.length > 0);
  const fillers = (4 - (list.length % 4)) % 4;

  const chips: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: t('home.all'), count: TOOLS.length },
    ...CATEGORIES.map((id) => ({
      id,
      label: t(`categories.${id}`),
      count: TOOLS.filter((tool) => tool.category === id).length,
    })),
  ];

  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-[18px] px-4 pt-7 pb-8 sm:px-8"
    >
      <section className="flex flex-col gap-3.5">
        <label className="relative block w-full">
          <span className="sr-only">{t('header.searchTools')}</span>
          <span className="pointer-events-none absolute top-1/2 left-[18px] flex -translate-y-1/2 text-mu">
            <Icon name="search" size={22} />
          </span>
          <input
            id="tool-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('home.searchPlaceholder')}
            autoComplete="off"
            className="h-[58px] w-full rounded-[16px] border border-bd2 bg-sf pr-14 pl-[52px] text-[17px] text-tx shadow-[0_1px_2px_rgb(0_0_0/0.04)] outline-none focus:border-ac focus:shadow-[0_0_0_3px_var(--acs)] max-sm:h-[52px] max-sm:text-[16px] [&::-webkit-search-cancel-button]:hidden"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-4 flex h-6 min-w-6 -translate-y-1/2 items-center justify-center rounded-[6px] border border-bd2 bg-sf2 font-mono text-[13px] text-mu max-sm:hidden">
            /
          </kbd>
        </label>
        <nav
          aria-label={t('home.categories')}
          className="scrollbar-none -mr-4 flex gap-2 overflow-x-auto pr-4 sm:mr-0 sm:flex-wrap sm:overflow-visible sm:pr-0"
        >
          {chips.map((chip) => {
            const on = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(chip.id)}
                className={cn(
                  'flex h-[38px] shrink-0 cursor-pointer items-center gap-2 rounded-full border pr-3.5 pl-2 text-[14px] font-medium',
                  on ? 'border-pr bg-pr text-prf' : 'border-bd2 bg-sf text-tx hover:bg-sf2',
                )}
              >
                {chip.id === 'all' ? (
                  <span className="flex size-6 items-center justify-center rounded-[8px] bg-sf2 text-tx">
                    <Icon name="apps" size={15} />
                  </span>
                ) : (
                  <CategoryTile category={chip.id} icon={CATEGORY_ICON[chip.id]} size="xs" />
                )}
                {chip.label}
                <span className="text-[13px] opacity-65">{chip.count}</span>
              </button>
            );
          })}
        </nav>
      </section>

      {showPersonal && (
        <section className="scrollbar-none -mr-4 flex items-center gap-2 overflow-x-auto pr-4 sm:mr-0 sm:pr-0">
          {favourites.length > 0 && (
            <>
              <h2 className="sr-only">{t('home.favourites')}</h2>
              <span aria-hidden="true" className="flex shrink-0 text-ac">
                <Icon name="starFill" size={17} />
              </span>
              <PillList ids={favourites} />
            </>
          )}
          {favourites.length > 0 && recentOnly.length > 0 && (
            <span aria-hidden="true" className="mx-1.5 h-6 w-px shrink-0 bg-bd2" />
          )}
          {recentOnly.length > 0 && (
            <>
              <h2 className="sr-only">{t('home.recent')}</h2>
              <span aria-hidden="true" className="flex shrink-0 text-mu">
                <Icon name="clock" size={17} />
              </span>
              <PillList ids={recentOnly} />
            </>
          )}
        </section>
      )}

      <section className="flex flex-col gap-2.5" aria-live="polite">
        {searching && (
          <h2 className="m-0 font-head text-[16px] font-bold">{t('home.results', { count: list.length })}</h2>
        )}
        {list.length > 0 ? (
          <ul className="m-0 grid list-none grid-cols-1 gap-px overflow-hidden rounded-[16px] border border-bd bg-bd p-0 sm:grid-cols-2 lg:grid-cols-4">
            {list.map((tool) => (
              <ToolCell
                key={tool.id}
                tool={tool}
                fav={isFavourite(tool.id)}
                onToggle={() => toggle(tool.id)}
              />
            ))}
            {Array.from({ length: fillers }, (_, index) => (
              <li key={`filler-${index}`} aria-hidden="true" className="hidden bg-sf lg:block" />
            ))}
            {list.length % 2 === 1 && <li aria-hidden="true" className="hidden bg-sf sm:block lg:hidden" />}
          </ul>
        ) : (
          <p className="m-0 rounded-[16px] border border-bd bg-sf p-[18px] text-[15px] text-mu">
            {t('home.noMatch', { query: query.trim() })}
          </p>
        )}
      </section>
    </main>
  );
}

function PillList({ ids }: { ids: ToolId[] }) {
  const { t } = useTranslation();
  return (
    <ul className="m-0 flex list-none gap-2 p-0">
      {ids.map((id) => {
        const tool = getTool(id);
        if (!tool) return null;
        return (
          <li key={id} className="shrink-0">
            <Link
              to={tool.path}
              className="flex h-9 items-center gap-2 rounded-[10px] border border-bd bg-sf pr-3 pl-[5px] text-[14px] font-medium text-tx no-underline hover:bg-sf2"
            >
              <CategoryTile category={tool.category} icon={tool.icon} size="sm" />
              {t(`tools.${id}.name`)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ToolCell({ tool, fav, onToggle }: { tool: ToolDef; fav: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  const name = t(`tools.${tool.id}.name`);
  return (
    <li className="group relative flex h-[72px] items-center gap-3 bg-sf pr-1.5 pl-4 hover:bg-sf2 max-sm:h-16">
      <CategoryTile category={tool.category} icon={tool.icon} />
      <Link
        to={tool.path}
        className="min-w-0 flex-1 truncate text-[15px] font-semibold text-tx no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-[4px] focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-ac"
      >
        {name}
      </Link>
      <button
        type="button"
        aria-pressed={fav}
        aria-label={fav ? t('home.removeFav', { name }) : t('home.addFav', { name })}
        title={fav ? t('tool.removeFav') : t('tool.addFav')}
        onClick={onToggle}
        className={cn(
          'relative z-10 flex h-9 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[10px] focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100',
          fav ? 'text-ac sm:opacity-100' : 'text-mu',
        )}
      >
        <Icon name={fav ? 'starFill' : 'star'} size={17} />
      </button>
    </li>
  );
}
