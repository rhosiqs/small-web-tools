import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Banner } from '@/components/ui/Banner';
import { Button, IconButton } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { registerStrings } from '@/i18n';
import { type ApiFailure, getJson } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useServerConsent } from '@/lib/consent';
import { readStored, writeStored } from '@/lib/storage';
import { useStored, useStoredText } from '@/lib/useStored';
import { type CurrencyCode, RATE_CURRENCIES, type RatesResponse } from '@/shared/api';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { crossRate, formatMoney, parseAmount, parseRate, QUICK_AMOUNTS, rateText } from './money';

registerStrings('currency', en, zh);

const CACHE_KEY = 'currency.rates';
const CACHE_MS = 60 * 60 * 1000;
const isCode = (value: unknown): value is CurrencyCode =>
  typeof value === 'string' && (RATE_CURRENCIES as readonly string[]).includes(value);

interface CachedRates {
  fetched: number;
  data: RatesResponse;
}
const isCached = (value: unknown): value is CachedRates =>
  typeof value === 'object' && value !== null && typeof (value as CachedRates).fetched === 'number';

async function loadRates(): Promise<{ data: RatesResponse } | { failure: ApiFailure }> {
  const cached = readStored<CachedRates | null>(CACHE_KEY, null, isCached);
  if (cached && Date.now() - cached.fetched < CACHE_MS) return { data: cached.data };
  const result = await getJson<RatesResponse>('/api/rates');
  if (!result.ok) return { failure: result.failure };
  writeStored(CACHE_KEY, { fetched: Date.now(), data: result.data });
  return { data: result.data };
}

const SAMPLE_AMOUNT = '1,000';
const SAMPLE_RATE = '32.40';

export function CurrencyTool() {
  const { t, i18n } = useTranslation(['currency', 'common']);
  const lang = i18n.language;
  const names = useMemo(() => {
    try {
      return new Intl.DisplayNames(lang, { type: 'currency' });
    } catch {
      return null;
    }
  }, [lang]);
  const [amountText, setAmountText] = useStoredText('currency.amount', SAMPLE_AMOUNT);
  const [from, setFrom] = useStored<CurrencyCode>('currency.from', 'USD', isCode);
  const [to, setTo] = useStored<CurrencyCode>('currency.to', 'TWD', isCode);
  const [rateInput, setRateInput] = useStoredText('currency.rate', SAMPLE_RATE);
  const consent = useServerConsent('rates');
  const [rates, setRates] = useState<RatesResponse | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const [remember, setRemember] = useState(true);

  const fetchRates = useCallback(async () => {
    setBusy(true);
    setFailure(null);
    const result = await loadRates();
    setBusy(false);
    if ('failure' in result) setFailure(result.failure);
    else setRates(result.data);
  }, []);

  useEffect(() => {
    if (consent.allowed && !rates && !busy && !failure) void fetchRates();
  }, [consent.allowed, rates, busy, failure, fetchRates]);

  const live = consent.allowed && rates !== null && !manual;
  const liveRate = rates ? crossRate(rates, from, to) : null;
  useEffect(() => {
    if (live && liveRate) setRateInput(rateText(liveRate));
  }, [live, liveRate, setRateInput]);

  // Empty fields work on greyed examples, shown as placeholders. The example rate only fits USD → TWD.
  const amountSample = amountText.trim() === '';
  const rateSample = rateInput.trim() === '';
  const sampleRate = from === 'USD' && to === 'TWD' ? SAMPLE_RATE : '';
  const amount = parseAmount(amountSample ? SAMPLE_AMOUNT : amountText);
  const rate = parseRate(rateSample ? sampleRate : rateInput);
  const result = amount !== null && rate !== null ? formatMoney(amount * rate, to, lang) : '—';
  const resultSample = amountSample || rateSample;
  const updated = rates
    ? new Date(rates.updated * 1000).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })
    : '';

  const swap = () => {
    setFrom(to);
    setTo(from);
    if (rate && !rateSample) setRateInput(rateText(1 / rate));
  };
  const currencyOptions = RATE_CURRENCIES.map((code) => (
    <option key={code} value={code} title={names?.of(code) ?? code}>
      {code}
    </option>
  ));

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

  return (
    <ToolPage id="currency">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="flex flex-col gap-3">
            <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_116px_44px_minmax(0,1fr)_116px]">
              <label className="flex flex-col gap-1.5 text-[14px] font-medium" htmlFor="currency-amount">
                {t('from')}
                <Input
                  id="currency-amount"
                  inputMode="decimal"
                  aria-label={t('amount')}
                  aria-invalid={amount === null}
                  value={amountText}
                  placeholder={SAMPLE_AMOUNT}
                  onChange={(event) => setAmountText(event.target.value)}
                  className="h-[52px] text-[22px]"
                />
              </label>
              <Select
                aria-label={t('fromCurrency')}
                value={from}
                onChange={(event) => isCode(event.target.value) && setFrom(event.target.value)}
                className="[&_select]:h-[52px] [&_select]:text-[16px] [&_select]:font-semibold"
              >
                {currencyOptions}
              </Select>
              <IconButton
                icon="swap"
                label={t('swap')}
                onClick={swap}
                className="h-[52px] w-11 max-sm:w-full"
              />
              <div className="flex flex-col gap-1.5 text-[14px] font-medium">
                <span id="currency-to">{t('to')}</span>
                <output
                  aria-labelledby="currency-to"
                  aria-live="polite"
                  className={cn(
                    'flex h-[52px] items-center truncate rounded-[10px] bg-sf2 px-3 font-mono text-[22px] font-semibold',
                    resultSample && 'text-mu',
                  )}
                >
                  {result}
                </output>
              </div>
              <Select
                aria-label={t('toCurrency')}
                value={to}
                onChange={(event) => isCode(event.target.value) && setTo(event.target.value)}
                className="[&_select]:h-[52px] [&_select]:text-[16px] [&_select]:font-semibold"
              >
                {currencyOptions}
              </Select>
            </div>
            {amount === null && (
              <p role="alert" className="m-0 text-[13px] text-bad">
                {t('invalidAmount')}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] bg-sf2 px-3 py-2.5">
              <label htmlFor="currency-rate" className="flex items-center gap-2 text-[14px] font-medium">
                {t('rate')}
                <span className="font-mono text-[14px] font-normal">1 {from} =</span>
              </label>
              <Input
                id="currency-rate"
                inputMode="decimal"
                aria-label={t('rateField', { from, to })}
                aria-invalid={rate === null}
                value={rateInput}
                placeholder={sampleRate}
                onChange={(event) => {
                  setRateInput(event.target.value);
                  setManual(true);
                }}
                className="h-9 w-32 font-mono"
              />
              <span className="font-mono text-[14px]">{to}</span>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[12px] font-semibold',
                  live ? 'bg-ok-bg text-ok' : 'bg-sf text-tx2',
                )}
              >
                {live ? t('liveRate', { time: updated }) : t('yourRate')}
              </span>
              {consent.allowed && rates && manual && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon="refresh"
                  iconSize={15}
                  onClick={() => setManual(false)}
                >
                  {t('backToLive')}
                </Button>
              )}
              <span className="ml-auto font-mono text-[13px] text-tx2">
                {rate ? t('inverse', { from, to, value: rateText(1 / rate) }) : t('invalidRate')}
              </span>
            </div>
          </Card>

          <Card className="flex flex-wrap items-center gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-[12px] bg-warn-bg text-warn">
              <Icon name="cloud" size={22} />
            </span>
            <div className="min-w-60 flex-1">
              <h2 className="m-0 font-head text-[15px] font-bold">
                {consent.allowed ? t('usingLive') : t('liveTitle')}
              </h2>
              <p className="m-0 text-[14px] leading-snug text-tx2">
                {consent.allowed ? t('usingLiveText') : t('liveText')}
                {rates && (
                  <>
                    {' '}
                    <a
                      href={rates.source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="underline underline-offset-2"
                    >
                      {t('source', { name: rates.source.name })}
                    </a>
                    {' · '}
                    {t('updated', { time: updated })}
                  </>
                )}
              </p>
            </div>
            {consent.allowed ? (
              <Button
                onClick={() => {
                  consent.revoke();
                  setRates(null);
                  setManual(false);
                }}
              >
                {t('stopLive')}
              </Button>
            ) : (
              <div className="flex flex-col items-end gap-1.5">
                <Button variant="primary" onClick={() => consent.allow(remember)} disabled={busy}>
                  {t('allowFetch')}
                </Button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-tx2">
                  <input
                    type="checkbox"
                    className="size-3.5"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  {t('rememberChoice')}
                </label>
              </div>
            )}
          </Card>
          {failure && (
            <Banner
              tone="bad"
              action={
                <Button size="sm" onClick={fetchRates}>
                  {t('common:actions.retry')}
                </Button>
              }
            >
              {failureText}
            </Banner>
          )}
        </div>

        <Card className="overflow-hidden p-0 sm:p-0">
          <CardHeader
            title={t('quick')}
            className="mb-0 px-4 pt-3.5 pb-2.5"
            actions={<span className="font-mono text-[12px] text-mu">{t('pair', { from, to })}</span>}
          />
          <dl className="m-0">
            {QUICK_AMOUNTS.map((value) => (
              <div
                key={value}
                className="flex min-h-[35px] items-center justify-between border-t border-bd px-4 font-mono text-[14px]"
              >
                <dt>
                  {value.toLocaleString(lang)} {from}
                </dt>
                <dd className={cn('m-0 font-semibold', rateSample && 'text-mu')}>
                  {rate ? `${formatMoney(value * rate, to, lang)} ${to}` : '—'}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </ToolPage>
  );
}
