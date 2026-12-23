import ipaddr from 'ipaddr.js';
import type { IpResponse } from '../src/shared/api';
import { fail, json, readLimited, USER_AGENT, upstreamFail } from './http';
import { repairEncoding } from './mojibake';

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

function fromIpWho(base: Base, payload: IpWhoPayload): IpResponse {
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
      isp: repairEncoding(payload.connection?.isp || payload.connection?.org),
    },
  };
}

/**
 * Without ?ip=, describe the visitor's own address from Cloudflare's request data (no third party).
 * With ?ip=, look a public address up at ip.sb, falling back to ipwho.is. Reserved ranges are answered locally.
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
      network: { asn: cf.asn, isp: repairEncoding(cf.asOrganization) },
    };
    return json(body);
  }

  // ipwho.is rate-limits Cloudflare's shared egress addresses, so ip.sb answers first and
  // ipwho.is is the fallback. Both see only the typed address.
  let lastStatus = 0;
  for (const provider of PROVIDERS) {
    const result = await ask(provider, base, fetcher);
    if (typeof result === 'number') {
      lastStatus = result;
      continue;
    }
    return json(result, { cache: 'private, max-age=3600' });
  }
  return upstreamFail(lastStatus);
}

type Base = Omit<IpResponse, 'source'>;

interface Provider {
  url: (ip: string) => string;
  /** Maps the provider payload to our response. */
  map: (base: Base, payload: unknown) => IpResponse;
}

interface IpSbPayload {
  city?: string;
  region?: string;
  country?: string;
  country_code?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  asn?: number;
  isp?: string;
  organization?: string;
}

function fromIpSb(base: Base, payload: IpSbPayload): IpResponse {
  return {
    ...base,
    source: 'ip.sb',
    location: {
      city: payload.city || undefined,
      region: payload.region || undefined,
      country: payload.country || undefined,
      countryCode: payload.country_code || undefined,
      latitude: num(payload.latitude),
      longitude: num(payload.longitude),
      timezone: payload.timezone || undefined,
    },
    network: { asn: num(payload.asn), isp: repairEncoding(payload.isp || payload.organization) },
  };
}

const PROVIDERS: Provider[] = [
  {
    url: (ip) => `https://api.ip.sb/geoip/${encodeURIComponent(ip)}`,
    map: (base, payload) => fromIpSb(base, payload as IpSbPayload),
  },
  {
    url: (ip) => `https://ipwho.is/${encodeURIComponent(ip)}`,
    map: (base, payload) =>
      (payload as IpWhoPayload).success === false
        ? { ...base, source: 'ipwho.is' }
        : fromIpWho(base, payload as IpWhoPayload),
  },
];

/** The mapped answer, or the upstream status (0 for a network or format failure). */
async function ask(provider: Provider, base: Base, fetcher: typeof fetch): Promise<IpResponse | number> {
  let upstream: Response;
  try {
    upstream = await fetcher(provider.url(base.ip), {
      headers: { accept: 'application/json', 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    return 0;
  }
  if (!upstream.ok) return upstream.status;
  const text = await readLimited(upstream, 64 * 1024);
  if (text === null) return 0;
  try {
    return provider.map(base, JSON.parse(text));
  } catch {
    return 0;
  }
}
