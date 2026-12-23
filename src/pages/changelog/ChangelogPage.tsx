import releases from 'virtual:changelog';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { DocPage, TextLink, textLink } from '@/components/layout/DocPage';
import { currentLang, registerStrings } from '@/i18n';
import { REPO_URL } from '@/lib/site';
import en from './i18n/en';
import zh from './i18n/zh-TW';

registerStrings('changelog', en, zh);

type Release = (typeof releases)[number];

/** "v0.9.14-beta" belongs to "v0.9". */
const seriesOf = (tag: string) => tag.split('.').slice(0, 2).join('.');
const SERIES = [...new Set(releases.map((release) => seriesOf(release.tag)))].map(
  (series) => [series, releases.filter((release) => seriesOf(release.tag) === series)] as const,
);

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
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-3 lg:grid-cols-[72px_minmax(0,1fr)]">
        <nav aria-label={t('series')}>
          <ul className="scrollbar-none m-0 flex list-none gap-x-4 overflow-x-auto p-0 lg:sticky lg:top-[72px] lg:flex-col">
            {SERIES.map(([series]) => (
              <li key={series}>
                <Link
                  to="/changelog"
                  hash={series}
                  className="flex h-8 items-center font-mono text-[13.5px] text-tx2 no-underline hover:text-ac hover:underline"
                >
                  {series}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-col gap-3">
          {SERIES.map(([series, list]) => (
            <section
              key={series}
              id={series}
              aria-labelledby={`${series}-title`}
              className="scroll-mt-[72px]"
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
