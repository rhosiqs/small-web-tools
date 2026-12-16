import ipaddr from 'ipaddr.js';

const BLOCKED_HOSTS = /(^|\.)(localhost|local|internal|intranet|home\.arpa|localdomain)$/i;

/** Only public http(s) URLs on default ports; no credentials, no IP literals outside public unicast. */
export function publicUrl(input: string): URL | null {
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== '80' && url.port !== '443') return null;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host || BLOCKED_HOSTS.test(host)) return null;
  if (ipaddr.isValid(host)) {
    let address = ipaddr.parse(host);
    if (address.kind() === 'ipv6' && (address as ipaddr.IPv6).isIPv4MappedAddress()) {
      address = (address as ipaddr.IPv6).toIPv4Address();
    }
    if (address.range() !== 'unicast') return null;
  } else if (!host.includes('.')) {
    return null;
  }
  url.hash = '';
  return url;
}

export class FetchBlocked extends Error {}

/**
 * Fetch a public URL, following at most `maxRedirects` redirects and re-checking each hop.
 * In production the Worker also runs with `global_fetch_strictly_public`, so names that
 * resolve to private addresses are refused by the platform.
 */
export async function safeFetch(
  url: URL,
  init: { accept: string; timeoutMs?: number; fetcher?: typeof fetch; maxRedirects?: number },
): Promise<Response> {
  let current = url;
  const fetcher = init.fetcher ?? fetch;
  for (let hop = 0; hop <= (init.maxRedirects ?? 3); hop += 1) {
    const response = await fetcher(current.toString(), {
      redirect: 'manual',
      headers: {
        accept: init.accept,
        'user-agent': 'SmallWebToolsFontScanner/1.0 (+https://github.com/rhosiqs/small-web-tools)',
      },
      signal: AbortSignal.timeout(init.timeoutMs ?? 8000),
    });
    if (response.status < 300 || response.status >= 400) return response;
    const location = response.headers.get('location');
    const next = location ? publicUrl(new URL(location, current).toString()) : null;
    if (!next) throw new FetchBlocked('redirect');
    current = next;
  }
  throw new FetchBlocked('too-many-redirects');
}
