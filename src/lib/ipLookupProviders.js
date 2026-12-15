export const IP_LOOKUP_TIMEOUT_MS = 5000;

export function countryNameFromCode(code) {
  if (!code || !/^[A-Z]{2}$/i.test(code)) return '';
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) || '';
  } catch {
    return '';
  }
}

export function finiteCoordinate(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

// Windows-1252 characters for the bytes 0x80-0x9F; everything else in
// U+0000-U+00FF maps to its own byte value.
const CP1252_BYTES = new Map([
  ['\u20ac', 0x80], ['\u201a', 0x82], ['\u0192', 0x83], ['\u201e', 0x84], ['\u2026', 0x85],
  ['\u2020', 0x86], ['\u2021', 0x87], ['\u02c6', 0x88], ['\u2030', 0x89], ['\u0160', 0x8a],
  ['\u2039', 0x8b], ['\u0152', 0x8c], ['\u017d', 0x8e], ['\u2018', 0x91], ['\u2019', 0x92],
  ['\u201c', 0x93], ['\u201d', 0x94], ['\u2022', 0x95], ['\u2013', 0x96], ['\u2014', 0x97],
  ['\u02dc', 0x98], ['\u2122', 0x99], ['\u0161', 0x9a], ['\u203a', 0x9b], ['\u0153', 0x9c],
  ['\u017e', 0x9e], ['\u0178', 0x9f],
]);
const LOST_BYTE = 0xff;

function utf8SequenceLength(byte) {
  if (byte >= 0xf0 && byte <= 0xf4) return 4;
  if (byte >= 0xe0) return byte <= 0xef ? 3 : 0;
  if (byte >= 0xc2) return 2;
  return 0;
}

/**
 * Undo UTF-8 text that an upstream decoded as Windows-1252, such as
 * "ä¸­æ–‡" for "中文". Bytes that Windows-1252 cannot represent arrive as
 * spaces; each sequence that lost one becomes a single U+FFFD. Text that is
 * not a clean misdecoding (genuine Latin-1, real CJK) is returned unchanged.
 * @param {string} text
 * @returns {string}
 */
export function repairMisdecodedUtf8(text) {
  if (typeof text !== 'string' || !/[\u00c2-\u00f4]/u.test(text)) return text;
  /** @type {number[]} */
  const bytes = [];
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    const mapped = code <= 0xff ? code : CP1252_BYTES.get(character);
    if (mapped === undefined) return text;
    bytes.push(mapped);
  }

  let lostSequences = 0;
  for (let index = 0; index < bytes.length;) {
    const length = utf8SequenceLength(bytes[index]);
    if (length < 2) {
      index += 1;
      continue;
    }
    let lost = false;
    for (let offset = 1; offset < length && index + offset < bytes.length; offset += 1) {
      if (bytes[index + offset] === 0x20) {
        bytes[index + offset] = LOST_BYTE;
        lost = true;
      }
    }
    if (lost) lostSequences += 1;
    index += length;
  }

  const decoded = new TextDecoder('utf-8').decode(new Uint8Array(bytes)).replace(/\ufffd+/gu, '\ufffd');
  const replacements = (decoded.match(/\ufffd/gu) || []).length;
  if (replacements > lostSequences || decoded.length >= text.length) return text;
  return decoded;
}

/**
 * The current UTC offset of an IANA time zone, for example "UTC+08:00".
 * @param {string} timeZone
 * @param {Date} [date]
 * @returns {string}
 */
export function formatUtcOffset(timeZone, date = new Date()) {
  if (!timeZone) return '';
  try {
    const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
      .formatToParts(date)
      .find((part) => part.type === 'timeZoneName')?.value || '';
    if (name === 'GMT') return 'UTC+00:00';
    return /^GMT[+-]\d{2}:\d{2}$/u.test(name) ? name.replace('GMT', 'UTC') : '';
  } catch {
    return '';
  }
}

export function getIpLookupProviders(ip = '') {
  const encodedIp = encodeURIComponent(ip);
  return [
    { name: 'api.ip.sb', url: ip ? `https://api.ip.sb/geoip/${encodedIp}` : 'https://api.ip.sb/geoip' },
    { name: 'ipapi.co', url: ip ? `https://ipapi.co/${encodedIp}/json/` : 'https://ipapi.co/json/' },
    { name: 'ipinfo.io', url: ip ? `https://ipinfo.io/${encodedIp}/json` : 'https://ipinfo.io/json' },
  ];
}

export function normalizeProviderResponse(provider, data) {
  const common = {
    ip: data.ip || '',
    city: data.city || '',
    region: data.region || '',
    postal: data.postal || '',
    org: repairMisdecodedUtf8(data.org || data.isp || data.organization || ''),
    asn: data.asn ? String(data.asn).replace(/^AS/i, 'AS') : '',
    timezone: data.timezone || '',
    utc_offset: data.utc_offset || '',
    latitude: finiteCoordinate(data.latitude),
    longitude: finiteCoordinate(data.longitude),
  };

  if (provider === 'api.ip.sb') {
    return {
      ...common,
      country_name: data.country || '',
      country_code: (data.country_code || '').toUpperCase(),
      asn: data.asn ? `AS${String(data.asn).replace(/^AS/i, '')}` : '',
    };
  }

  if (provider === 'ipinfo.io') {
    const [latitude, longitude] = data.loc
      ? data.loc.split(',').map(finiteCoordinate)
      : [null, null];
    const countryCode = (data.country || '').toUpperCase();
    return {
      ...common,
      country_name: countryNameFromCode(countryCode),
      country_code: countryCode,
      latitude,
      longitude,
    };
  }

  return {
    ...common,
    country_name: data.country_name || '',
    country_code: (data.country_code || '').toUpperCase(),
  };
}

async function fetchProviderJson(provider, { fetchImpl, signal, headers }) {
  const response = await fetchImpl(provider.url, { signal, headers });
  if (!response.ok) throw new Error(`${provider.name} returned ${response.status}`);
  const data = await response.json();
  if (data.error) throw new Error(data.reason || `${provider.name} rejected lookup`);
  return data;
}

export async function lookupIpGeolocation(ip = '', options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = options.timeoutMs || IP_LOOKUP_TIMEOUT_MS;
  const headers = options.headers || {
    Accept: 'application/json',
    'User-Agent': 'Small-Web-Tools/1.0',
  };
  const onProviderError = options.onProviderError || (() => {});

  if (typeof fetchImpl !== 'function') throw new Error('Fetch is unavailable');

  let lastErrorMessage = '';
  for (const provider of getIpLookupProviders(ip)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const data = await fetchProviderJson(provider, {
        fetchImpl,
        signal: controller.signal,
        headers,
      });
      return normalizeProviderResponse(provider.name, data);
    } catch (error) {
      lastErrorMessage = error instanceof Error ? error.message : String(error);
      onProviderError(provider, error);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(lastErrorMessage || 'All IP lookup providers failed');
}
