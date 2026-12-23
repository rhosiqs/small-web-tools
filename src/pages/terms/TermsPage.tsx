import { Link } from '@tanstack/react-router';
import { Trans, useTranslation } from 'react-i18next';
import { DocPage, TextLink, textLink, useLongDate } from '@/components/layout/DocPage';
import { Card, CardHeader } from '@/components/ui/Card';
import { registerStrings } from '@/i18n';
import { CONTACT_EMAIL, LICENSE_URL, POLICY_UPDATED, THIRD_PARTY_LICENSES } from '@/lib/site';
import licenseText from '../../../LICENSE?raw';
import en from './i18n/en';
import zh from './i18n/zh-TW';

registerStrings('terms', en, zh);

const SECTIONS = [
  'service',
  'warranty',
  'yours',
  'thirdParty',
  'liability',
  'license',
  'changes',
  'contact',
] as const;

/** The LICENSE file itself, unwrapped so it fits any width. A change to the file changes the page. */
const LICENSE_PARAGRAPHS = licenseText
  .trim()
  .split(/\n\s*\n/)
  .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' '));

export function TermsPage() {
  const { t } = useTranslation('terms');
  const date = useLongDate(POLICY_UPDATED);
  const components = {
    privacy: <Link to="/privacy" className={textLink} />,
    license: <TextLink href={LICENSE_URL} />,
    others: <TextLink href={THIRD_PARTY_LICENSES} />,
    mail: <TextLink href={`mailto:${CONTACT_EMAIL}`} />,
  };
  return (
    <DocPage title={t('title')} meta={`${t('updated', { date })} · ${t('note')}`}>
      <ol className="m-0 grid list-none gap-px overflow-hidden rounded-[16px] border border-bd bg-bd p-0 md:grid-cols-2">
        {SECTIONS.map((key, index) => (
          <li key={key} className="flex min-w-0 gap-3 bg-sf p-4 sm:p-5">
            <span className="w-5 shrink-0 font-mono text-[13px] leading-6 text-mu">{index + 1}</span>
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="m-0 font-head text-[15px] leading-6 font-bold">{t(`sections.${key}.title`)}</h2>
              <p className="m-0 text-[14.5px] leading-relaxed [overflow-wrap:anywhere] text-tx2">
                <Trans
                  t={t}
                  i18nKey={`sections.${key}.body`}
                  values={{ email: CONTACT_EMAIL }}
                  components={components}
                />
              </p>
            </div>
          </li>
        ))}
      </ol>
      <LicenceCard />
    </DocPage>
  );
}

function LicenceCard() {
  const { t } = useTranslation('terms');
  return (
    <Card>
      <CardHeader
        title={t('licence.title')}
        actions={<span className="text-right text-[13px] text-mu">{t('licence.binding')}</span>}
        className="mb-1 flex-wrap"
      />
      <dl className="m-0 grid gap-x-8 gap-y-2 text-[14.5px] leading-relaxed md:grid-cols-3">
        {(['may', 'must', 'noWarranty'] as const).map((key) => (
          <div key={key}>
            <dt className="font-semibold">{t(`licence.${key}`)}</dt>
            <dd className="m-0 text-tx2">{t(`licence.${key}Body`)}</dd>
          </div>
        ))}
      </dl>
      <section
        aria-label={t('licence.text')}
        lang="en"
        className="mt-3 border-bd border-t pt-3 text-[13px] leading-relaxed text-tx2 md:columns-2 md:gap-8"
      >
        {LICENSE_PARAGRAPHS.map((paragraph) => (
          <p key={paragraph} className="m-0 mb-2 last:mb-0">
            {paragraph}
          </p>
        ))}
      </section>
    </Card>
  );
}
