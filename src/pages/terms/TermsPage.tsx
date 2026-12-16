import { Link } from '@tanstack/react-router';
import { Trans, useTranslation } from 'react-i18next';
import { DocPage, TextLink, textLink, useLongDate } from '@/components/layout/DocPage';
import { registerStrings } from '@/i18n';
import { CONTACT_EMAIL, LICENSE_URL, POLICY_UPDATED } from '@/lib/site';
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

export function TermsPage() {
  const { t } = useTranslation('terms');
  const date = useLongDate(POLICY_UPDATED);
  const components = {
    privacy: <Link to="/privacy" className={textLink} />,
    license: <TextLink href={LICENSE_URL} />,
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
    </DocPage>
  );
}
