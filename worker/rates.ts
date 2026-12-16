import { type CurrencyCode, RATE_CURRENCIES, type RatesResponse } from '../src/shared/api';
import { fail, json, readLimited, USER_AGENT, upstreamFail } from './http';

const PROVIDER = 'https://open.er-api.com/v6/latest/USD';
const SOURCE = { name: 'ExchangeRate-API', url: 'https://www.exchangerate-api.com' };
const CACHE_SECONDS = 3600;

interface ProviderPayload {
  result?: string;
  time_last_update_unix?: number;
  rates?: Record<string, unknown>;
}

export function pickRates(payload: ProviderPayload, now: number): RatesResponse | null {
  if (payload.result !== 'success') return null;
  const updated = Number(payload.time_last_update_unix);
  if (!Number.isFinite(updated) || updated <= 0 || updated * 1000 > now + 86_400_000) return null;
  const rates = {} as Record<CurrencyCode, number>;
  for (const code of RATE_CURRENCIES) {
    const value = payload.rates?.[code];
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
    rates[code] = value;
  }
  return { base: 'USD', updated, rates, source: SOURCE };
}

/** Today's rates against USD. Nothing from the visitor is sent to the provider. */
export async function handleRates(fetcher: typeof fetch = fetch, now = Date.now()): Promise<Response> {
  let upstream: Response;
  try {
    upstream = await fetcher(PROVIDER, {
      headers: { accept: 'application/json', 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(8000),
      cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true },
    } as RequestInit);
  } catch {
    return upstreamFail(0);
  }
  if (!upstream.ok) return upstreamFail(upstream.status);
  const text = await readLimited(upstream, 256 * 1024);
  if (text === null) return fail('upstream', 502);
  let picked: RatesResponse | null = null;
  try {
    picked = pickRates(JSON.parse(text) as ProviderPayload, now);
  } catch {
    picked = null;
  }
  if (!picked) return fail('upstream', 502);
  return json(picked, { cache: `public, max-age=${CACHE_SECONDS}` });
}
