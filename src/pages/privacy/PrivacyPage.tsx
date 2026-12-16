import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { DocPage, TextLink, useLongDate } from '@/components/layout/DocPage';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { CategoryTile } from '@/components/ui/CategoryTile';
import { Icon, type IconName } from '@/components/ui/Icon';
import { registerStrings } from '@/i18n';
import { useServerConsent } from '@/lib/consent';
import { CONTACT_EMAIL, ISSUES_URL, POLICY_UPDATED } from '@/lib/site';
import { storedKeys } from '@/lib/storage';
import { clearAllStored } from '@/lib/useStored';
import { getTool, type ToolId } from '@/tools/registry';
import en from './i18n/en';
import zh from './i18n/zh-TW';

registerStrings('privacy', en, zh);

const SUMMARY: { key: 'local' | 'none' | 'server'; icon: IconName; tone: string }[] = [
  { key: 'local', icon: 'lock', tone: 'bg-ok-bg text-ok' },
  { key: 'none', icon: 'shield', tone: 'bg-sf2 text-tx2' },
  { key: 'server', icon: 'cloud', tone: 'bg-warn-bg text-warn' },
];

const FLOWS = [
  'rates',
  'ip',
  'ipOwn',
  'map',
  'fonts',
  'fontPreview',
  'fontFile',
  'images',
  'hosting',
] as const;
const COLUMNS = ['sent', 'to', 'without'] as const;

/** Server permission keys, as used by each tool's useServerConsent call. */
const PERMISSIONS: { consent: string; tool: ToolId }[] = [
  { consent: 'rates', tool: 'currency' },
  { consent: 'ip', tool: 'ip' },
  { consent: 'fonts', tool: 'fonts' },
];

export function PrivacyPage() {
  const { t } = useTranslation('privacy');
  const date = useLongDate(POLICY_UPDATED);
  return (
    <DocPage title={t('title')} meta={t('updated', { date })}>
      <div className="grid gap-px overflow-hidden rounded-[16px] border border-bd bg-bd md:grid-cols-3">
        {SUMMARY.map(({ key, icon, tone }) => (
          <div key={key} className="flex gap-3 bg-sf p-4">
            <span className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] ${tone}`}>
              <Icon name={icon} size={19} />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 className="m-0 font-head text-[15px] leading-snug font-bold">{t(`summary.${key}`)}</h2>
              <p className="m-0 text-[13.5px] leading-relaxed text-tx2">{t(`summary.${key}Note`)}</p>
            </div>
          </div>
        ))}
      </div>

      <Card className="p-0 sm:p-0">
        <CardHeader title={t('flows.title')} className="mb-0 px-4 pt-3 pb-2 sm:px-5" />
        <table className="w-full border-collapse text-left text-[14px] max-lg:block">
          <colgroup className="max-lg:hidden">
            <col className="w-[20%]" />
            <col className="w-[24%]" />
            <col className="w-[34%]" />
            <col className="w-[22%]" />
          </colgroup>
          <thead className="text-[13px] text-mu max-lg:hidden">
            <tr className="border-bd border-t">
              <th className="py-2 pr-2 pl-5 font-semibold">{t('flows.feature')}</th>
              {COLUMNS.map((column) => (
                <th key={column} className="px-2 py-2 font-semibold last:pr-5">
                  {t(`flows.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="max-lg:block">
            {FLOWS.map((row) => (
              <tr
                key={row}
                className="border-bd border-t align-top max-lg:flex max-lg:flex-col max-lg:gap-1 max-lg:px-4 max-lg:py-2.5"
              >
                <th scope="row" className="py-2.5 pr-2 pl-5 font-semibold max-lg:p-0">
                  {t(`flows.rows.${row}.feature`)}
                </th>
                {COLUMNS.map((column) => (
                  <td key={column} className="px-2 py-2.5 leading-relaxed text-tx2 last:pr-5 max-lg:p-0">
                    <span className="font-semibold text-mu lg:hidden">
                      {t('flows.label', { name: t(`flows.${column}`) })}
                    </span>
                    {t(`flows.rows.${row}.${column}`)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <StorageCard />
        <div className="flex flex-col gap-4">
          <PermissionsCard />
          <Card>
            <CardHeader title={t('links.title')} className="mb-1" />
            <p className="m-0 text-[14.5px] leading-relaxed text-tx2">{t('links.body')}</p>
          </Card>
          <Card>
            <CardHeader title={t('contact.title')} className="mb-1" />
            <p className="m-0 text-[14.5px] leading-relaxed text-tx2">
              <Trans
                t={t}
                i18nKey="contact.body"
                values={{ email: CONTACT_EMAIL }}
                components={{
                  mail: <TextLink href={`mailto:${CONTACT_EMAIL}`} />,
                  github: <TextLink href={ISSUES_URL} />,
                }}
              />
            </p>
          </Card>
        </div>
      </div>
    </DocPage>
  );
}

function StorageCard() {
  const { t } = useTranslation(['privacy', 'common']);
  const [count, setCount] = useState(() => storedKeys().length);
  const [cleared, setCleared] = useState(false);
  const clear = () => {
    clearAllStored();
    setCount(storedKeys().length);
    setCleared(true);
  };
  return (
    <Card className="flex flex-col">
      <CardHeader title={t('storage.title')} className="mb-1" />
      <p className="m-0 text-[14.5px] leading-relaxed text-tx2">{t('storage.body')}</p>
      <ul className="my-3 flex list-none flex-col gap-px overflow-hidden rounded-[12px] border border-bd bg-bd p-0 text-[14px]">
        {(['prefs', 'tools', 'permissions', 'work'] as const).map((item) => (
          <li key={item} className="flex gap-2.5 bg-sf px-3 py-2 leading-relaxed">
            <Icon name="check" size={16} className="mt-1 shrink-0 text-ok" />
            {t(`storage.items.${item}`)}
          </li>
        ))}
      </ul>
      <p className="m-0 mb-4 flex gap-2.5 text-[14px] leading-relaxed text-tx2">
        <Icon name="x" size={16} className="mt-1 shrink-0 text-bad" />
        {t('storage.never')}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-3 border-bd border-t pt-4 max-lg:mt-4">
        <span className="text-[14px] text-tx2" aria-live="polite">
          {cleared ? t('storage.cleared') : t('storage.count', { count })}
        </span>
        <Button
          variant="danger"
          className="ml-auto"
          onClick={clear}
          disabled={count === 0}
          whyDisabled={t('common:blocked.nothingSaved')}
        >
          <Icon name="trash" size={16} />
          {t('storage.clear')}
        </Button>
      </div>
    </Card>
  );
}

function PermissionsCard() {
  const { t } = useTranslation('privacy');
  return (
    <Card>
      <CardHeader title={t('permissions.title')} className="mb-2" />
      <ul className="m-0 flex list-none flex-col gap-px overflow-hidden rounded-[12px] border border-bd bg-bd p-0">
        {PERMISSIONS.map((entry) => (
          <PermissionRow key={entry.consent} {...entry} />
        ))}
      </ul>
    </Card>
  );
}

function PermissionRow({ consent, tool }: { consent: string; tool: ToolId }) {
  const { t } = useTranslation(['privacy', 'common']);
  const { allowed, revoke } = useServerConsent(consent);
  const info = getTool(tool);
  return (
    <li className="flex min-h-12 items-center gap-3 bg-sf px-3 py-1.5 text-[14.5px]">
      {info && <CategoryTile category={info.category} icon={info.icon} size="sm" />}
      <span className="min-w-0 flex-1 truncate font-semibold">{t(`common:tools.${tool}.name`)}</span>
      <span className={allowed ? 'text-[13px] font-semibold text-warn' : 'text-[13px] text-mu'}>
        {allowed ? t('permissions.allowed') : t('permissions.asks')}
      </span>
      {allowed && (
        <Button size="sm" variant="ghost" onClick={revoke}>
          {t('permissions.turnOff')}
        </Button>
      )}
    </li>
  );
}
