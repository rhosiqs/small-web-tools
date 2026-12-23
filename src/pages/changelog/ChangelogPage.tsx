import releases from 'virtual:changelog';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { DocPage, TextLink, textLink } from '@/components/layout/DocPage';
import { currentLang, registerStrings } from '@/i18n';
import { cn } from '@/lib/cn';
import { REPO_URL } from '@/lib/site';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { useCurrentSection } from './useCurrentSection';

registerStrings('changelog', en, zh);

type Release = (typeof releases)[number];

/** "v0.9.14-beta" belongs to "v0.9". */
const seriesOf = (tag: string) => tag.split('.').slice(0, 2).join('.');
const SERIES = [...new Set(releases.map((release) => seriesOf(release.tag)))].map(
  (series) => [series, releases.filter((release) => seriesOf(release.tag) === series)] as const,
);
const SERIES_IDS = SERIES.map(([series]) => series);

/** Every version on GitHub, read from its tags when the site is built (scripts/changelog.ts). */
export function ChangelogPage() {
  const { t } = useTranslation('changelog');
  return (
    <DocPage
      title={t('title')}
      meta={
        <>
          {t('versions', { count: releases.length })}
          {' · '}
          <TextLink href={`${REPO_URL}/releases`}>{t('github')}</TextLink>
        </>
      }
    >
      {SERIES.length === 0 && <p className="m-0 text-[14.5px] text-tx2">{t('none')}</p>}
      <div className="flex flex-col gap-x-4 lg:grid lg:grid-cols-[72px_minmax(0,1fr)]">
        <SeriesNav />
        <div className="flex min-w-0 flex-col gap-3">
          {SERIES.map(([series, list]) => (
            <section
              key={series}
              id={series}
              aria-labelledby={`${series}-title`}
              className="scroll-mt-[calc(var(--header)+60px)] lg:scroll-mt-[calc(var(--header)+20px)]"
            >
              <h2 id={`${series}-title`} className="sr-only">
                {series}
              </h2>
              <ul className="m-0 flex list-none flex-col gap-px overflow-hidden rounded-[14px] border border-bd bg-bd p-0">
                {list.map((release) => (
                  <ReleaseRow key={release.tag} release={release} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </DocPage>
  );
}

/** Links to the version groups. The one being read is highlighted and kept in view within the list. */
function SeriesNav() {
  const { t } = useTranslation('changelog');
  const { current, jumpTo } = useCurrentSection(SERIES_IDS);
  const list = useRef<HTMLUListElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when another link becomes current
  useEffect(() => {
    const box = list.current;
    const link = box?.querySelector<HTMLElement>('[aria-current]');
    if (!box || !link) return;
    // Scrolls only the list: scrollIntoView would also move the page.
    const outer = box.getBoundingClientRect();
    const inner = link.getBoundingClientRect();
    box.scrollBy({
      left: inner.left + inner.width / 2 - (outer.left + outer.width / 2),
      top: inner.top + inner.height / 2 - (outer.top + outer.height / 2),
    });
  }, [current]);

  return (
    <nav
      aria-label={t('series')}
      className="max-lg:sticky max-lg:top-(--header) max-lg:z-10 max-lg:-mx-4 max-lg:bg-bg max-lg:px-4 max-lg:py-2 sm:max-lg:-mx-8 sm:max-lg:px-8"
    >
      <ul
        ref={list}
        className="scrollbar-none m-0 flex list-none gap-1 overflow-auto p-0 lg:sticky lg:top-[calc(var(--header)+20px)] lg:max-h-[calc(100dvh-var(--header)-36px)] lg:flex-col lg:gap-0.5"
      >
        {SERIES_IDS.map((series) => (
          <li key={series} className="shrink-0">
            <a
              href={`#${series}`}
              aria-current={series === current ? 'location' : undefined}
              onClick={() => jumpTo(series)}
              className={cn(
                'flex h-8 items-center rounded-[8px] px-2.5 font-mono text-[13.5px] no-underline transition-colors focus-visible:-outline-offset-2',
                series === current ? 'bg-pr text-prf' : 'text-tx2 hover:bg-sf2 hover:text-tx',
              )}
            >
              {series}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function ReleaseRow({ release: { tag, date, changes } }: { release: Release }) {
  const { i18n } = useTranslation();
  const lang = currentLang();
  const text = changes[lang] ?? changes.en;
  return (
    <li className="grid gap-x-4 gap-y-1 bg-sf px-4 py-2 text-[14.5px] leading-6 sm:grid-cols-[112px_116px_minmax(0,1fr)] max-sm:grid-cols-[auto_1fr]">
      <span>
        <a
          href={`${REPO_URL}/releases/tag/${tag}`}
          rel="noopener"
          className={`${textLink} font-mono text-[13.5px] font-semibold`}
        >
          {/* One tag on GitHub is misspelt; its address has to stay as it is. */}
          {tag.replace(/-beat$/, '-beta')}
        </a>
      </span>
      <time dateTime={date} className="text-[13.5px] whitespace-nowrap text-mu">
        {new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeZone: 'UTC' }).format(
          new Date(date),
        )}
      </time>
      <ul
        lang={text === changes.en ? 'en' : lang}
        className="m-0 list-disc pl-4 text-tx2 marker:text-mu max-sm:col-span-2"
      >
        {text.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </li>
  );
}
