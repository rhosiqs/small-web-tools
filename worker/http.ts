import type { ApiError } from '../src/shared/api';

const API_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
};

export function json(
  body: unknown,
  init: { status?: number; cache?: string; headers?: Record<string, string> } = {},
) {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { ...API_HEADERS, 'cache-control': init.cache ?? 'no-store', ...init.headers },
  });
}

/** Identifies our requests to providers; some refuse requests that carry no User-Agent at all. */
export const USER_AGENT = 'SmallWebTools/1.0 (+https://github.com/rhosiqs/small-web-tools)';

export function upstreamFail(upstreamStatus: number) {
  return json({ error: 'upstream', upstreamStatus } satisfies ApiError, { status: 502 });
}

export function fail(error: ApiError['error'], status: number, retryAfter?: number) {
  const body: ApiError = retryAfter ? { error, retryAfter } : { error };
  return json(body, { status, headers: retryAfter ? { 'retry-after': String(retryAfter) } : {} });
}

export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/** Per-client limit using the Workers Rate Limiting binding. A missing binding (local tests) allows the call. */
export async function limited(
  limiter: RateLimiter | undefined,
  request: Request,
  period = 60,
): Promise<Response | null> {
  if (!limiter) return null;
  const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const { success } = await limiter.limit({ key });
  return success ? null : fail('rate-limited', 429, period);
}

/** Read a body up to `maxBytes`; returns null, without reading the rest, when it is larger. */
export async function readBytes(response: Response, maxBytes: number): Promise<Uint8Array | null> {
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (declared > maxBytes) return null;
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readLimited(response: Response, maxBytes: number): Promise<string | null> {
  const bytes = await readBytes(response, maxBytes);
  return bytes && new TextDecoder().decode(bytes);
}
