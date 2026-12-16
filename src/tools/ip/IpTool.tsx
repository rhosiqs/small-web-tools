import ipaddr from 'ipaddr.js';
import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Banner, Skeleton } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { Input } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { registerStrings } from '@/i18n';
import { type ApiFailure, getJson } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useServerConsent } from '@/lib/consent';
import { isStringArray } from '@/lib/storage';
import { useStored } from '@/lib/useStored';
import type { IpResponse } from '@/shared/api';
import en from './i18n/en';
import zh from './i18n/zh-TW';

registerStrings('ip', en, zh);

const KNOWN_RANGES = new Set(Object.keys(en.ranges));

export function validIp(text: string) {
  const value = text.trim();
  if (!value) return true;
  if (value.includes(':')) return ipaddr.IPv6.isValid(value);
  return ipaddr.IPv4.isValidFourPartDecimal(value);
}

function formatCoordinates(lat: number, lon: number) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lon).toFixed(4)}° ${ew}`;
}

export function IpTool() {
  const { t, i18n } = useTranslation(['ip', 'common']);
  const consent = useServerConsent('ip');
  const [text, setText] = useState('');
  const [recent, setRecent] = useStored<string[]>('ip.recent', [], isStringArray);
  const [result, setResult] = useState<IpResponse | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [map, setMap] = useState(false);
  const valid = validIp(text);

  const lookUp = async (value = text) => {
    if (!validIp(value)) return;
    setBusy(true);
    setFailure(null);
    setMap(false);
    const query = value.trim();
    const response = await getJson<IpResponse>(query ? `/api/ip?ip=${encodeURIComponent(query)}` : '/api/ip');
    setBusy(false);
    if (!response.ok) {
      setFailure(response.failure);
      return;
    }
    setResult(response.data);
    if (query)
      setRecent((previous) =>
        [response.data.ip, ...previous.filter((ip) => ip !== response.data.ip)].slice(0, 5),
      );
  };

  const start = () => {
    if (!consent.allowed) consent.allow(true);
    void lookUp();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    start();
  };

  // With permission already remembered, show the visitor's own address straight away.
  // biome-ignore lint/correctness/useExhaustiveDependencies: run once on open
  useEffect(() => {
    if (consent.allowed) void lookUp('');
  }, []);

  const location = result?.location;
  const lat = location?.latitude;
  const lon = location?.longitude;
  const hasPoint = lat !== undefined && lon !== undefined;
  const rangeKey = result && KNOWN_RANGES.has(result.range) ? result.range : 'other';
  const localTime =
    location?.timezone &&
    (() => {
      try {
        return new Date().toLocaleTimeString(i18n.language, {
          timeZone: location.timezone,
          hour: '2-digit',
          minute: '2-digit',
        });
      } catch {
        return null;
      }
    })();

  const rows: { key: keyof typeof en.rows; value?: string; mono?: boolean }[] = result
    ? [
        { key: 'ip', value: result.ip, mono: true },
        {
          key: 'type',
          value: t('typeValue', { version: result.version, range: t(`ranges.${rangeKey as 'public'}`) }),
        },
        { key: 'city', value: [location?.city, location?.postal].filter(Boolean).join(', ') || undefined },
        {
          key: 'region',
          value: [location?.region, location?.country].filter(Boolean).join(', ') || undefined,
        },
        { key: 'isp', value: result.network?.isp },
        { key: 'asn', value: result.network?.asn ? `AS${result.network.asn}` : undefined, mono: true },
        {
          key: 'timezone',
          value: location?.timezone
            ? localTime
              ? t('timeNow', { zone: location.timezone, time: localTime })
              : location.timezone
            : undefined,
        },
        {
          key: 'coordinates',
          value: hasPoint ? `${lat.toFixed(4)}, ${lon.toFixed(4)}` : undefined,
          mono: true,
        },
      ]
    : [];

  const failureText = failure
    ? failure.kind === 'offline'
      ? t('common:states.offline')
      : failure.kind === 'rate-limited'
        ? t('common:states.rateLimited', { seconds: failure.seconds })
        : failure.kind === 'no-server'
          ? t('common:states.noServer')
          : failure.kind === 'network'
            ? t('common:states.networkError')
            : t('common:states.serverError')
    : '';

  const osm = hasPoint ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=11/${lat}/${lon}` : '';
  const embed = hasPoint
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${lon - 0.08},${lat - 0.05},${lon + 0.08},${lat + 0.05}&layer=mapnik&marker=${lat},${lon}`
    : '';

  return (
    <ToolPage id="ip">
      <Card className="flex flex-col gap-2.5">
        <form className="flex gap-2" onSubmit={submit}>
          <Input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t('placeholder')}
            aria-label={t('address')}
            aria-invalid={!valid}
            spellCheck={false}
            autoComplete="off"
            className="h-12 flex-1 font-mono text-[18px] placeholder:font-sans placeholder:text-[15px]"
          />
          {consent.allowed && (
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={!valid || busy}
              className="h-12 px-5.5"
            >
              {t('lookUp')}
            </Button>
          )}
        </form>
        {!valid && (
          <p role="alert" className="m-0 text-[13px] text-bad">
            {t('invalid')}
          </p>
        )}
        {consent.allowed ? (
          <p className="m-0 text-[13px] text-mu">
            {text.trim() ? t('consented') : t('ownNote')}{' '}
            {recent.length > 0 && (
              <>
                {t('recent')}{' '}
                {recent.map((ip, index) => (
                  <span key={ip}>
                    {index > 0 && ' · '}
                    <button
                      type="button"
                      onClick={() => {
                        setText(ip);
                        void lookUp(ip);
                      }}
                      className="cursor-pointer font-mono text-tx2 underline underline-offset-2"
                    >
                      {ip}
                    </button>
                  </span>
                ))}{' '}
                ·{' '}
                <button
                  type="button"
                  className="cursor-pointer underline underline-offset-2"
                  onClick={consent.revoke}
                >
                  {t('common:consent.turnOff')}
                </button>
              </>
            )}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-[12px] bg-warn-bg px-3 py-2.5 text-[14px] text-warn">
            <Icon name="cloud" size={18} />
            <span className="min-w-60 flex-1 text-tx">{t('consentText')}</span>
            <Button variant="primary" size="sm" disabled={!valid || busy} onClick={start}>
              {t('allow')}
            </Button>
          </div>
        )}
      </Card>

      {failure && (
        <Banner
          tone="bad"
          className="mt-4"
          action={
            <Button size="sm" onClick={() => lookUp()}>
              {t('common:actions.retry')}
            </Button>
          }
        >
          {failureText}
        </Banner>
      )}

      {(result || busy) && (
        <div
          className="mt-4 grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_420px]"
          aria-live="polite"
          aria-busy={busy}
        >
          {busy && !result ? (
            <Skeleton className="h-64" />
          ) : (
            <dl
              className={cn(
                'm-0 grid content-start gap-px self-start overflow-hidden rounded-[16px] border border-bd bg-bd sm:grid-cols-2',
                busy && 'opacity-60',
              )}
            >
              {rows.map((row) => (
                <div key={row.key} className="flex min-h-16 items-center gap-2.5 bg-sf py-2.5 pr-2 pl-4">
                  <div className="min-w-0 flex-1">
                    <dt className="text-[13px] text-mu">{t(`rows.${row.key}`)}</dt>
                    <dd
                      className={cn(
                        'm-0 mt-0.5 text-[16px] font-semibold break-words',
                        row.mono && 'font-mono',
                      )}
                    >
                      {row.value ?? '—'}
                    </dd>
                  </div>
                  {row.value && (
                    <CopyButton
                      value={row.value}
                      variant="ghost"
                      iconOnly
                      label={t('copyRow', { name: t(`rows.${row.key}`) })}
                    />
                  )}
                </div>
              ))}
            </dl>
          )}
          <Card className="flex flex-col overflow-hidden p-0 sm:p-0">
            <div className="relative flex min-h-60 flex-1 flex-col items-center justify-center gap-2.5 bg-sf2 p-5 text-center">
              {map && hasPoint ? (
                <iframe
                  title={t('mapTitle', { place: location?.city ?? result?.ip ?? '' })}
                  src={embed}
                  className="absolute inset-0 size-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  sandbox="allow-scripts allow-same-origin"
                />
              ) : hasPoint ? (
                <>
                  <span className="text-ac">
                    <Icon name="pin" size={34} />
                  </span>
                  <div className="font-mono text-[15px] font-semibold">{formatCoordinates(lat, lon)}</div>
                  <p className="m-0 max-w-72 text-[13px] text-mu">{t('mapNote')}</p>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    <Button onClick={() => setMap(true)}>{t('showMap')}</Button>
                    <a
                      href={osm}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-bd2 bg-sf px-3.5 text-[14px] font-semibold hover:bg-sf2"
                    >
                      {t('openMap')}
                      <Icon name="external" size={15} />
                    </a>
                  </div>
                </>
              ) : (
                <p className="m-0 max-w-72 text-[14px] text-mu">
                  {result && result.range !== 'public'
                    ? t('reservedNote')
                    : result
                      ? t('noLocation')
                      : t('empty')}
                </p>
              )}
            </div>
            <p className="m-0 border-t border-bd px-3.5 py-2.5 text-[13px] text-mu">{t('approximate')}</p>
          </Card>
        </div>
      )}
    </ToolPage>
  );
}
