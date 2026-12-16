import type { ApiError } from '@/shared/api';

export type ApiFailure =
  | { kind: 'offline' }
  | { kind: 'rate-limited'; seconds: number }
  | { kind: 'network' }
  | { kind: 'server'; code?: ApiError['error'] };

export type ApiResult<T> = { ok: true; data: T } | { ok: false; failure: ApiFailure };

/** GET one of our own /api endpoints and sort failures into the few cases the interface explains. */
export async function getJson<T>(path: string, signal?: AbortSignal): Promise<ApiResult<T>> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    return { ok: false, failure: { kind: 'offline' } };
  let response: Response;
  try {
    response = await fetch(path, { signal, headers: { accept: 'application/json' } });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    return { ok: false, failure: { kind: 'network' } };
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: treated as a server error below.
  }
  if (response.ok && body !== null) return { ok: true, data: body as T };
  if (response.status === 429) {
    const seconds = Number(
      response.headers.get('retry-after') ?? (body as ApiError | null)?.retryAfter ?? 60,
    );
    return { ok: false, failure: { kind: 'rate-limited', seconds: Number.isFinite(seconds) ? seconds : 60 } };
  }
  return { ok: false, failure: { kind: 'server', code: (body as ApiError | null)?.error } };
}
