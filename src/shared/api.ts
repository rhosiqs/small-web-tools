/** Shapes shared by the Worker and the browser, so both sides agree at compile time. */

export const RATE_CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'CNY',
  'TWD',
  'HKD',
  'SGD',
  'CAD',
  'AUD',
  'KRW',
  'INR',
  'PHP',
  'MYR',
  'THB',
  'VND',
  'NZD',
  'CHF',
  'ZAR',
  'BRL',
  'MXN',
] as const;
export type CurrencyCode = (typeof RATE_CURRENCIES)[number];

export interface RatesResponse {
  base: 'USD';
  /** Unix seconds of the provider's last update. */
  updated: number;
  rates: Record<CurrencyCode, number>;
  source: { name: string; url: string };
}

export interface IpResponse {
  ip: string;
  version: 4 | 6;
  /** public, or the reserved range the address belongs to (private, loopback, ...). */
  range: string;
  /** Present when the address is public and a location is known. */
  location?: {
    city?: string;
    postal?: string;
    region?: string;
    country?: string;
    countryCode?: string;
    latitude?: number;
    longitude?: number;
    timezone?: string;
  };
  network?: { asn?: number; isp?: string };
  /** Where the location came from: Cloudflare for your own address, the provider for others. */
  source?: 'cloudflare' | 'ip.sb' | 'ipwho.is';
}

export type FontRole = 'headings' | 'body' | 'code';

export interface FontFaceInfo {
  weight: string;
  style: string;
  format: string;
  url: string;
  unicodeRange?: string;
}

export interface FontFamilyInfo {
  family: string;
  faces: FontFaceInfo[];
  /** Where the page's CSS applies the family: headings, body text, code. */
  roles: FontRole[];
  /** Hosts that serve the font files. */
  hosts: string[];
}

export interface FontsResponse {
  page: string;
  families: FontFamilyInfo[];
  stylesheets: number;
  /** True when limits stopped the scan early. */
  truncated: boolean;
}

export interface ApiError {
  error: 'bad-request' | 'rate-limited' | 'upstream' | 'blocked' | 'not-found' | 'too-large';
  retryAfter?: number;
  /** For `upstream`: the provider's HTTP status, or 0 when it could not be reached. Helps diagnose outages. */
  upstreamStatus?: number;
}
