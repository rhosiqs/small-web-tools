/** What a QR code holds, for each kind of content. Payload formats follow what phone cameras understand. */

export const CONTENT_TYPES = ['link', 'text', 'wifi', 'email', 'phone'] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

export interface Content {
  type: ContentType;
  link: string;
  text: string;
  ssid: string;
  password: string;
  security: WifiSecurity;
  hidden: boolean;
  email: string;
  subject: string;
  phone: string;
}

export const DEFAULT_CONTENT: Content = {
  type: 'link',
  link: 'https://example.com/menu',
  text: 'Table 12 · Ask for the daily special',
  ssid: 'Cafe Guest',
  password: '',
  security: 'WPA',
  hidden: false,
  email: 'hello@example.com',
  subject: '',
  phone: '+886 2 1234 5678',
};

/** Starts empty: DEFAULT_CONTENT supplies greyed examples until something is typed. */
export const EMPTY_CONTENT: Content = {
  ...DEFAULT_CONTENT,
  link: '',
  text: '',
  ssid: '',
  email: '',
  phone: '',
};

/** The fields that must be filled for each type; when all are empty the example is used. */
const MAIN_FIELDS: Record<Content['type'], (keyof Content)[]> = {
  link: ['link'],
  text: ['text'],
  wifi: ['ssid', 'password'],
  email: ['email', 'subject'],
  phone: ['phone'],
};

/** Older builds stored the examples as real values; clear them once when the page opens. */
export function withoutStoredSamples(content: Content): Content {
  const cleaned = { ...content };
  for (const key of ['link', 'text', 'ssid', 'email', 'phone'] as const) {
    if (cleaned[key] === DEFAULT_CONTENT[key]) cleaned[key] = '';
  }
  return cleaned;
}

/** Empty fields of the current type replaced by the example. */
export function withSample(content: Content): { content: Content; sample: boolean } {
  const cleaned = content;
  const fields = MAIN_FIELDS[cleaned.type];
  const sample = fields.every((key) => cleaned[key] === '');
  if (!sample) return { content: cleaned, sample };
  const filled = { ...cleaned };
  for (const key of fields) (filled as Record<string, unknown>)[key] = DEFAULT_CONTENT[key];
  return { content: filled, sample };
}

export type ContentProblem = 'empty' | 'link' | 'email' | 'phone' | 'ssid' | 'password';

/** Wi-Fi fields escape \ ; , : and " with a backslash (the de-facto ZXing format). */
export const escapeWifi = (value: string) => value.replace(/([\\;,:"])/g, '\\$1');

/** Add https:// to a bare domain; leave any other scheme alone. */
export function normaliseLink(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^[a-z][a-z\d+.-]*:/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function payload(content: Content): { value: string } | { problem: ContentProblem } {
  switch (content.type) {
    case 'link': {
      const link = normaliseLink(content.link);
      if (!link) return { problem: 'empty' };
      try {
        const url = new URL(link);
        if (
          (url.protocol === 'http:' || url.protocol === 'https:') &&
          !url.hostname.includes('.') &&
          url.hostname !== 'localhost'
        ) {
          return { problem: 'link' };
        }
      } catch {
        return { problem: 'link' };
      }
      return { value: link };
    }
    case 'text':
      return content.text ? { value: content.text } : { problem: 'empty' };
    case 'wifi': {
      if (!content.ssid) return { problem: 'ssid' };
      if (content.security !== 'nopass' && !content.password) return { problem: 'password' };
      const parts = [`T:${content.security}`, `S:${escapeWifi(content.ssid)}`];
      if (content.security !== 'nopass') parts.push(`P:${escapeWifi(content.password)}`);
      if (content.hidden) parts.push('H:true');
      return { value: `WIFI:${parts.join(';')};;` };
    }
    case 'email': {
      const address = content.email.trim();
      if (!address) return { problem: 'empty' };
      if (!EMAIL.test(address)) return { problem: 'email' };
      const subject = content.subject.trim();
      return {
        value: subject ? `mailto:${address}?subject=${encodeURIComponent(subject)}` : `mailto:${address}`,
      };
    }
    case 'phone': {
      const digits = content.phone.replace(/[\s().-]/g, '');
      if (!digits) return { problem: 'empty' };
      if (!/^\+?\d{3,15}$/.test(digits)) return { problem: 'phone' };
      return { value: `tel:${digits}` };
    }
  }
}

/** Saved between visits; the Wi-Fi password never is. */
export function forStorage(content: Content): Content {
  return { ...content, password: '' };
}

export function isContent(value: unknown): value is Content {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    CONTENT_TYPES.includes(v.type as ContentType) &&
    ['link', 'text', 'ssid', 'password', 'email', 'subject', 'phone'].every(
      (key) => typeof v[key] === 'string',
    ) &&
    (v.security === 'WPA' || v.security === 'WEP' || v.security === 'nopass') &&
    typeof v.hidden === 'boolean'
  );
}
