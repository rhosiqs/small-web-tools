/** What a QR code holds, for each kind of content. Payload formats follow what phone cameras understand. */

/** 'text' covers links too: a bare domain gets https:// added. */
export const CONTENT_TYPES = ['text', 'wifi', 'email', 'phone'] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

export interface Content {
  type: ContentType;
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
  type: 'text',
  text: 'https://example.com/menu',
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
  text: '',
  ssid: '',
  email: '',
  phone: '',
};

/** The fields that must be filled for each type; when all are empty the example is used. */
const MAIN_FIELDS: Record<Content['type'], (keyof Content)[]> = {
  text: ['text'],
  wifi: ['ssid', 'password'],
  email: ['email', 'subject'],
  phone: ['phone'],
};

/** Examples that older builds stored as real values. */
const LEGACY_SAMPLES: Partial<Record<keyof Content, string[]>> = {
  text: ['https://example.com/menu', 'Table 12 · Ask for the daily special'],
  ssid: ['Cafe Guest'],
  email: ['hello@example.com'],
  phone: ['+886 2 1234 5678'],
};

/** Older builds stored the examples as real values; clear them once when the page opens. */
export function withoutStoredSamples(content: Content): Content {
  const cleaned = { ...content };
  for (const [key, values] of Object.entries(LEGACY_SAMPLES) as [keyof Content, string[]][]) {
    if (values.includes(cleaned[key] as string)) (cleaned as Record<string, unknown>)[key] = '';
  }
  return cleaned;
}

/** What older builds may have saved: a separate Link type with its own field. */
export type StoredContent = Omit<Content, 'type'> & { type: ContentType | 'link'; link?: string };

/** Link and Text were one field apart in older builds; a saved link becomes the text. */
export function upgradeContent(stored: StoredContent): Content {
  const { link, type, ...rest } = stored;
  if (type !== 'link') return { ...rest, type };
  return { ...rest, type: 'text', text: link || rest.text };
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

export type ContentProblem = 'empty' | 'email' | 'phone' | 'ssid' | 'password';

/** Wi-Fi fields escape \ ; , : and " with a backslash (the de-facto ZXing format). */
export const escapeWifi = (value: string) => value.replace(/([\\;,:"])/g, '\\$1');

/** A bare domain such as example.com/menu, with no scheme and no spaces. */
const BARE_DOMAIN = /^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,63}(?::\d{1,5})?(?:[/?#]\S*)?$/i;

/** Text is encoded exactly as typed, except that a bare domain gets https:// so phones open it. */
export function textPayload(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return BARE_DOMAIN.test(trimmed) ? `https://${trimmed}` : text;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function payload(content: Content): { value: string } | { problem: ContentProblem } {
  switch (content.type) {
    case 'text': {
      const value = textPayload(content.text);
      return value ? { value } : { problem: 'empty' };
    }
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

export function isStoredContent(value: unknown): value is StoredContent {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    (CONTENT_TYPES.includes(v.type as ContentType) || v.type === 'link') &&
    (v.link === undefined || typeof v.link === 'string') &&
    ['text', 'ssid', 'password', 'email', 'subject', 'phone'].every((key) => typeof v[key] === 'string') &&
    (v.security === 'WPA' || v.security === 'WEP' || v.security === 'nopass') &&
    typeof v.hidden === 'boolean'
  );
}
