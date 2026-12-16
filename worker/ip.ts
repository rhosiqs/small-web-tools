import ipaddr from 'ipaddr.js';
import type { IpResponse } from '../src/shared/api';
import { fail, json, readLimited, USER_AGENT, upstreamFail } from './http';

export function classify(input: string): { ip: string; version: 4 | 6; range: string } | null {
  const text = input.trim();
  if (!text || text.length > 64 || !ipaddr.isValid(text)) return null;
  let address = ipaddr.parse(text);
  if (address.kind() === 'ipv6' && (address as ipaddr.IPv6).isIPv4MappedAddress()) {
    address = (address as ipaddr.IPv6).toIPv4Address();
  }
  // ipaddr accepts shorthand like "1" or "0x1"; only canonical dotted quads and IPv6 text are allowed here.
  if (address.kind() === 'ipv4' && !ipaddr.IPv4.isValidFourPartDecimal(text) && !text.includes(':'))
    return null;
  const range = address.range();
  return {
    ip: address.toString(),
    version: address.kind() === 'ipv4' ? 4 : 6,
    range: range === 'unicast' ? 'public' : range,
  };
}

interface CfProperties {
  city?: string;
  postalCode?: string;
  region?: string;
  country?: string;
  latitude?: string;
  longitude?: string;
  timezone?: string;
  asn?: number;
  asOrganization?: string;
}

const num = (value: unknown) => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

function countryName(code: string | undefined) {
  if (!code) return undefined;
  try {
    return new Intl.DisplayNames('en', { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

interface IpWhoPayload {
  success?: boolean;
  city?: string;
  postal?: string;
  region?: string;
  country?: string;
  country_code?: string;
  latitude?: number;
  longitude?: number;
  timezone?: { id?: string };
  connection?: { asn?: number; isp?: string; org?: string };
}

export function fromIpWho(base: Omit<IpResponse, 'source'>, payload: IpWhoPayload): IpResponse {
  return {
    ...base,
    source: 'ipwho.is',
    location: {
      city: payload.city || undefined,
      postal: payload.postal || undefined,
      region: payload.region || undefined,
      country: payload.country || undefined,
      countryCode: payload.country_code || undefined,
      latitude: num(payload.latitude),
      longitude: num(payload.longitude),
      timezone: payload.timezone?.id || undefined,
    },
    network: {
      asn: num(payload.connection?.asn),
      isp: payload.connection?.isp || payload.connection?.org || undefined,
    },
  };
}

/**
 * Without ?ip=, describe the visitor's own address from Cloudflare's request data (no third party).
 * With ?ip=, look a public address up at ipwho.is. Reserved ranges are answered locally.
 */
export async function handleIp(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  const url = new URL(request.url);
  const asked = url.searchParams.get('ip');
  const own = asked === null || asked.trim() === '';
  const raw = own ? (request.headers.get('cf-connecting-ip') ?? '') : asked;
  const base = classify(raw);
  if (!base) return fail('bad-request', 400);
  if (base.range !== 'public') return json(base satisfies IpResponse);

  if (own) {
    const cf = ((request as Request & { cf?: CfProperties }).cf ?? {}) as CfProperties;
    const body: IpResponse = {
      ...base,
      source: 'cloudflare',
      location: {
        city: cf.city,
        postal: cf.postalCode,
        region: cf.region,
        country: countryName(cf.country),
        countryCode: cf.country,
        latitude: num(cf.latitude),
        longitude: num(cf.longitude),
        timezone: cf.timezone,
      },
      network: { asn: cf.asn, isp: cf.asOrganization },
    };
    return json(body);
  }

  let upstream: Response;
  try {
    upstream = await fetcher(`https://ipwho.is/${encodeURIComponent(base.ip)}`, {
      headers: { accept: 'application/json', 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return upstreamFail(0);
  }
  if (!upstream.ok) return upstreamFail(upstream.status);
  const text = await readLimited(upstream, 64 * 1024);
  if (text === null) return fail('upstream', 502);
  let payload: IpWhoPayload;
  try {
    payload = JSON.parse(text) as IpWhoPayload;
  } catch {
    return fail('upstream', 502);
  }
  if (payload.success === false) return json({ ...base, source: 'ipwho.is' } satisfies IpResponse);
  return json(fromIpWho(base, payload), { cache: 'private, max-age=3600' });
}
