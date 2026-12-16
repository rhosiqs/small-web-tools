import { legacyPathTarget } from '../src/shared/legacy';
import { handleFontFile } from './fontFile';
import { handleFonts } from './fonts';
import { fail, limited, type RateLimiter } from './http';
import { handleIp } from './ip';
import { handleRates } from './rates';

export interface Env {
  ASSETS: Fetcher;
  LIMIT_IP?: RateLimiter;
  LIMIT_FONTS?: RateLimiter;
  LIMIT_FONT_FILES?: RateLimiter;
  LIMIT_RATES?: RateLimiter;
}

export async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname.startsWith('/api/')) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return fail('bad-request', 405);
    switch (url.pathname) {
      case '/api/rates':
        return (await limited(env.LIMIT_RATES, request)) ?? handleRates();
      case '/api/ip':
        return (await limited(env.LIMIT_IP, request)) ?? handleIp(request);
      case '/api/fonts':
        return (await limited(env.LIMIT_FONTS, request)) ?? handleFonts(request);
      case '/api/font-file':
        return (await limited(env.LIMIT_FONT_FILES, request)) ?? handleFontFile(request);
      default:
        return fail('not-found', 404);
    }
  }

  // Links from the previous site: /home/..., /simple/... and old top-level slugs.
  const legacy = legacyPathTarget(url.pathname);
  if (legacy) {
    const target = new URL(legacy, url.origin);
    for (const [key, value] of url.searchParams) {
      if (!target.searchParams.has(key) && key !== 'tool') target.searchParams.set(key, value);
    }
    return Response.redirect(target.toString(), 301);
  }

  return env.ASSETS.fetch(request);
}

export default { fetch: route } satisfies ExportedHandler<Env>;
