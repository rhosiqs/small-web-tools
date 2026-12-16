import { fail } from './http';
import { FetchBlocked, publicUrl, safeFetch } from './safeFetch';

export const FONT_FILE_MAX = 3 * 1024 * 1024;

/** Content types by the file's first bytes. Anything else is refused, so this is no general proxy. */
export function fontType(bytes: Uint8Array): string | null {
  const tag = String.fromCharCode(...bytes.slice(0, 4));
  if (tag === 'wOF2') return 'font/woff2';
  if (tag === 'wOFF') return 'font/woff';
  if (tag === 'OTTO') return 'font/otf';
  if (tag === 'true' || (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0))
    return 'font/ttf';
  return null;
}

/**
 * Fetch one font file for a Font Extractor preview whose host refuses the browser (no CORS).
 * Only called after that refusal; nothing is stored or logged.
 */
export async function handleFontFile(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  const target = publicUrl(new URL(request.url).searchParams.get('url') ?? '');
  if (!target) return fail('bad-request', 400);
  let response: Response;
  try {
    response = await safeFetch(target, { accept: 'font/woff2,font/woff,font/*;q=0.9,*/*;q=0.1', fetcher });
  } catch (error) {
    return fail(error instanceof FetchBlocked ? 'blocked' : 'upstream', 502);
  }
  if (!response.ok) return fail('not-found', 502);
  if (Number(response.headers.get('content-length') ?? 0) > FONT_FILE_MAX) return fail('too-large', 502);
  const body = new Uint8Array(await response.arrayBuffer());
  if (body.byteLength > FONT_FILE_MAX) return fail('too-large', 502);
  const type = fontType(body);
  if (!type) return fail('bad-request', 415);
  return new Response(body, {
    headers: {
      'content-type': type,
      'cache-control': 'private, max-age=3600',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'cross-origin-resource-policy': 'same-origin',
    },
  });
}
