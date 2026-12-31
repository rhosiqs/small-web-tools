// @vitest-environment node
/* biome-ignore-all lint/suspicious/noExplicitAny: test assertions read loose JSON */
import { describe, expect, it } from 'vitest';
import { fontType, handleFontFile } from './fontFile';
import { collectFamilies, familyFromFile, parseCss, parseHtml, usageOf } from './fontParse';
import { handleFonts } from './fonts';
import { type Env, route } from './index';
import { classify, handleIp } from './ip';
import { repairEncoding } from './mojibake';
import { handleRates, pickRates } from './rates';
import { publicUrl } from './safeFetch';

const env = { ASSETS: { fetch: async () => new Response('asset') } } as unknown as Env;
const jsonResponse = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' }, ...init });

describe('routing', () => {
  it('redirects old site paths permanently, keeping extra query values', async () => {
    const response = await route(new Request('https://x.test/home/developer/qrcode?ref=a'), env);
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('https://x.test/qr?ref=a');
    const barcode = await route(new Request('https://x.test/simple/barcode'), env);
    expect(barcode.headers.get('location')).toBe('https://x.test/qr?mode=barcode');
  });
  it('serves assets and rejects unknown API paths', async () => {
    expect(await (await route(new Request('https://x.test/qr'), env)).text()).toBe('asset');
    expect((await route(new Request('https://x.test/api/nope'), env)).status).toBe(404);
    expect((await route(new Request('https://x.test/api/ip', { method: 'POST' }), env)).status).toBe(405);
  });
  it('applies rate limits', async () => {
    const limitedEnv = { ...env, LIMIT_IP: { limit: async () => ({ success: false }) } } as Env;
    const response = await route(new Request('https://x.test/api/ip'), limitedEnv);
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('60');
  });
});

describe('rates', () => {
  const payload = {
    result: 'success',
    time_last_update_unix: 1_765_000_000,
    rates: Object.fromEntries(
      [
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
        'XYZ',
      ].map((code, i) => [code, i + 1]),
    ),
  };
  it('keeps only supported currencies and validates the payload', () => {
    const picked = pickRates(payload, 1_765_000_000_000)!;
    expect(Object.keys(picked.rates)).toHaveLength(21);
    expect(pickRates({ ...payload, result: 'error' }, Date.now())).toBeNull();
    expect(pickRates({ ...payload, rates: { USD: 1 } }, Date.now())).toBeNull();
  });
  it('answers with cached JSON or a 502', async () => {
    const ok = await handleRates(async () => jsonResponse(payload), 1_765_000_000_000);
    expect(ok.headers.get('cache-control')).toContain('max-age=3600');
    expect(((await ok.json()) as any).base).toBe('USD');
    expect((await handleRates(async () => new Response('x', { status: 500 }))).status).toBe(502);
  });
});

describe('ip', () => {
  it('classifies addresses strictly', () => {
    expect(classify('8.8.8.8')).toEqual({ ip: '8.8.8.8', version: 4, range: 'public' });
    expect(classify('10.1.2.3')?.range).toBe('private');
    expect(classify('::ffff:8.8.8.8')?.ip).toBe('8.8.8.8');
    expect(classify('2001:4860:4860::8888')?.version).toBe(6);
    expect(classify('1')).toBeNull();
    expect(classify('999.1.1.1')).toBeNull();
    expect(classify('example.com')).toBeNull();
  });
  it('answers reserved ranges without calling the provider', async () => {
    let called = false;
    const response = await handleIp(new Request('https://x.test/api/ip?ip=192.168.1.1'), async () => {
      called = true;
      return jsonResponse({});
    });
    expect(called).toBe(false);
    expect((await response.json()) as any).toEqual({ ip: '192.168.1.1', version: 4, range: 'private' });
  });
  it('maps the ip.sb response', async () => {
    const response = await handleIp(new Request('https://x.test/api/ip?ip=8.8.8.8'), async (input) => {
      expect(String(input)).toBe('https://api.ip.sb/geoip/8.8.8.8');
      return jsonResponse({
        city: 'Mountain View',
        country: 'United States',
        country_code: 'US',
        latitude: 37.4,
        longitude: -122.07,
        timezone: 'America/Los_Angeles',
        asn: 15169,
        isp: 'Google LLC',
      });
    });
    const body = (await response.json()) as any;
    expect(body.source).toBe('ip.sb');
    expect(body.location.city).toBe('Mountain View');
    expect(body.network).toEqual({ asn: 15169, isp: 'Google LLC' });
  });
  it('falls back to ipwho.is when ip.sb fails', async () => {
    const asked: string[] = [];
    const response = await handleIp(new Request('https://x.test/api/ip?ip=8.8.8.8'), async (input) => {
      asked.push(String(input));
      if (String(input).includes('ip.sb')) return new Response('busy', { status: 429 });
      return jsonResponse({
        success: true,
        city: 'Mountain View',
        country_code: 'US',
        timezone: { id: 'America/Los_Angeles' },
        connection: { asn: 15169, isp: 'Google LLC' },
      });
    });
    expect(asked).toEqual(['https://api.ip.sb/geoip/8.8.8.8', 'https://ipwho.is/8.8.8.8']);
    const body = (await response.json()) as any;
    expect(body.source).toBe('ipwho.is');
    expect(body.location.timezone).toBe('America/Los_Angeles');
  });
  it('reports the last upstream status when every provider fails', async () => {
    const response = await handleIp(
      new Request('https://x.test/api/ip?ip=8.8.8.8'),
      async () => new Response('busy', { status: 429 }),
    );
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: 'upstream', upstreamStatus: 429 });
  });
  it('uses Cloudflare data for the visitor without a third party', async () => {
    const request = new Request('https://x.test/api/ip', { headers: { 'cf-connecting-ip': '1.1.1.1' } });
    Object.defineProperty(request, 'cf', {
      value: { city: 'Taipei', country: 'TW', asn: 3462, asOrganization: 'HiNet' },
    });
    const body = await (
      await handleIp(request, async () => {
        throw new Error('no provider');
      })
    ).json();
    expect(body).toMatchObject({
      ip: '1.1.1.1',
      source: 'cloudflare',
      location: { city: 'Taipei', countryCode: 'TW' },
    });
  });
  it('repairs a network name that Cloudflare sends as misread UTF-8', async () => {
    const isp = async (asOrganization: string) => {
      const request = new Request('https://x.test/api/ip', { headers: { 'cf-connecting-ip': '1.1.1.1' } });
      Object.defineProperty(request, 'cf', { value: { asn: 64500, asOrganization } });
      return ((await (await handleIp(request)).json()) as any).network.isp;
    };
    const name = 'Network Technology Group, Chunghwa Telecom Co., Ltd.';
    const misread = 'ä¸\u00adæ–‡åœ°å\u009d€:å\u008f°åŒ—å¸‚ä¿¡ç¾©è·¯ä¸€æ®µ21è™Ÿ';
    expect(await isp(`${name}, ${misread}`)).toBe(`${name}, 中文地址:台北市信義路一段21號`);
    // With the control characters replaced by spaces, two characters are gone for good.
    expect(await isp(`${name}, ${misread.replace(/[\u0080-\u009f]/g, ' ')}`)).toBe(name);
  });
  it('leaves correct network names alone', () => {
    for (const name of [
      'Google LLC',
      'Telefónica de España, S.A.U.',
      'São Paulo Informática, Ltda',
      'Société NESTLÉ® Générale',
      'Türk Telekomünikasyon Anonim Şirketi',
      '中華電信股份有限公司',
      'ООО «Сеть»',
    ])
      expect(repairEncoding(name)).toBe(name);
    expect(repairEncoding('TelefÃ³nica, España')).toBe('Telefónica, España');
    expect(repairEncoding('')).toBeUndefined();
    expect(repairEncoding(undefined)).toBeUndefined();
  });
});

describe('font scanning', () => {
  it('refuses non-public targets', () => {
    expect(publicUrl('example.com')?.toString()).toBe('https://example.com/');
    for (const bad of [
      'http://localhost',
      'http://127.0.0.1',
      'http://10.0.0.1/x',
      'ftp://example.com',
      'http://user:pw@example.com',
      'http://example.com:8080',
      'http://[::1]/',
      'intranet',
      'http://printer.local',
    ]) {
      expect(publicUrl(bad), bad).toBeNull();
    }
  });

  it('parses faces, imports and roles', () => {
    const css = `
      @import url("/more.css");
      /* @font-face { font-family: Ghost; src: url(ghost.woff2) } */
      @font-face { font-family: 'Inter'; font-weight: 100 900; src: url(/f/inter.woff2) format('woff2-variations'); unicode-range: U+0000-00FF; }
      @font-face { font-family: "Fira Code"; src: local('Fira Code'), url(https://cdn.test/fira.woff) format("woff"); }
      body { font-family: Inter, sans-serif }
      h1, h2 { font: 700 2rem/1.2 "Inter", sans-serif }
      pre, code { font-family: 'Fira Code', monospace }`;
    const parsed = parseCss(css, 'https://site.test/css/app.css');
    expect(parsed.imports).toEqual(['https://site.test/more.css']);
    expect(parsed.faces.map((f) => f.family)).toEqual(['Inter', 'Fira Code']);
    expect(parsed.faces[0]!.face).toMatchObject({
      url: 'https://site.test/f/inter.woff2',
      format: 'woff2',
      weight: '100 900',
    });
    const families = collectFamilies(parsed.faces, usageOf(parsed.uses, parsed.variables));
    expect(families.map((f) => [f.family, f.roles])).toEqual([
      ['Inter', ['headings', 'body']],
      ['Fira Code', ['code']],
    ]);
    expect(families[1]!.hosts).toEqual(['cdn.test']);
  });

  const rolesIn = (css: string) => {
    const { uses, variables } = parseCss(css, 'https://site.test/app.css');
    return Object.fromEntries([...usageOf(uses, variables)].map(([family, roles]) => [family, [...roles]]));
  };

  it('labels fonts that are set through CSS variables', () => {
    expect(
      rolesIn(`
        :root{--sans:"Chiron GoRound TC Variable",system-ui;--text:400 16px/25px var(--sans);--mono:Fira Code}
        .post{--sans:Other}
        .page-body{font:var(--text)}
        .post h1{font:600 clamp(38px, 4.6vw, calc(50px + 1vw))/1.14 var(--sans)}
        pre code{font-family:var(--missing, var(--mono)),monospace}`),
    ).toEqual({ 'chiron goround tc variable': ['body', 'headings'], 'fira code': ['code'] });
    // next/font sets the variable on a class.
    expect(rolesIn('.x_1{--f:Geist} body{font-family:var(--f)}')).toEqual({ geist: ['body'] });
    // With Tailwind the page-wide value then only refers to itself.
    expect(rolesIn(':root{--f:var(--f)} .x_1{--f:Geist} body{font-family:var(--f)}')).toEqual({
      geist: ['body'],
    });
    expect(rolesIn('p{font-family:Source Sans\\ 3}')).toEqual({ 'source sans 3': ['body'] });
  });

  it('ignores unknown, circular and exploding variables', () => {
    expect(rolesIn('body{font-family:var(--nope)}')).toEqual({});
    expect(rolesIn(':root{--a:var(--b);--b:var(--a)} body{font-family:var(--a)}')).toEqual({});
    const bomb = Array.from({ length: 9 }, (_, i) => `--v${i}:${`var(--v${i + 1}) `.repeat(60)};`).join('');
    expect(rolesIn(`:root{${bomb}} body{font-family:var(--v0)}`)).toEqual({});
  });

  it('labels by the element a rule ends in', () => {
    expect(
      rolesIn(
        '.prose h2{font-family:Head} .card-title{font-family:Card} body .icon{font-family:Icons} kbd{font-family:Keys} h2:before{font-family:Icons}',
      ),
    ).toEqual({ head: ['headings'], card: ['headings'] });
  });

  it('finds variables in another stylesheet', async () => {
    const pages: Record<string, string> = {
      'https://site.test/':
        '<link rel="stylesheet" href="/rules.css"><link rel="stylesheet" href="/theme.css">',
      'https://site.test/rules.css':
        '@font-face{font-family:Inter;src:url(/i.woff2)} body{font:var(--text)} h1{font-family:var(--sans)}',
      'https://site.test/theme.css': ':root{--sans:Inter,sans-serif;--text:16px/1.5 var(--sans)}',
    };
    const response = await handleFonts(
      new Request('https://x.test/api/fonts?url=site.test'),
      async (input) => new Response(pages[String(input)], { headers: { 'content-type': 'text/html' } }),
    );
    const body = (await response.json()) as any;
    expect(body.families[0].roles).toEqual(['headings', 'body']);
  });

  it('finds stylesheets in HTML', () => {
    const html = `<base href="/app/"><link rel="preload" href="x.css"><link href='a.css?x=1&amp;y=2' rel="stylesheet"><link rel=stylesheet href=b.css><style>@font-face{font-family:X;src:url(x.woff2)}</style>`;
    const parsed = parseHtml(html, 'https://site.test/page');
    expect(parsed.stylesheets).toEqual([
      'https://site.test/app/a.css?x=1&y=2',
      'https://site.test/app/b.css',
    ]);
    expect(parsed.inline).toHaveLength(1);
  });

  it('reads theme and print variants last and keeps font preloads', () => {
    const html = [
      '<link rel="stylesheet" href="/assets/light-8a97.css">',
      '<link rel="stylesheet" href="/assets/dark_high_contrast-a35c.css">',
      '<link rel="stylesheet" href="/p.css" media="print">',
      '<link rel="stylesheet" href="/assets/global-a1b6.css">',
      '<link rel="preload" href="/assets/MonaSansVF-wdth-7a868ff47c93bd97.woff2" as="font" crossorigin>',
    ].join('');
    const parsed = parseHtml(html, 'https://site.test/');
    expect(parsed.stylesheets).toEqual([
      'https://site.test/assets/global-a1b6.css',
      'https://site.test/assets/light-8a97.css',
      'https://site.test/assets/dark_high_contrast-a35c.css',
      'https://site.test/p.css',
    ]);
    expect(parsed.preloads).toEqual(['https://site.test/assets/MonaSansVF-wdth-7a868ff47c93bd97.woff2']);
    expect(familyFromFile(parsed.preloads[0]!)).toBe('MonaSansVF-wdth');
    expect(familyFromFile('https://x.test/Inter-Bold.woff2')).toBe('Inter-Bold');
    expect(familyFromFile('https://x.test/%E0%A4%A.woff2')).toBe('%E0%A4%A');
  });

  // 200 KB each. Patterns that rescan the rest of the text took from 5 seconds to minutes on these.
  it('reads hostile CSS and HTML in one pass', () => {
    const fill = (text: string) => text.repeat(200_000 / text.length);
    const started = performance.now();
    for (const css of [
      fill('a'),
      fill('/*'),
      `@import ${fill('a')}`,
      fill('@import x '),
      fill('@font-face{'),
      `@font-face{font-family:a;src:${fill('url(')}}`,
      `@font-face{font-family:a;src:url(${fill(' ')}}`,
      fill(`p{font:${'1 '.repeat(400)}}`),
    ]) {
      const parsed = parseCss(css, 'https://site.test/');
      usageOf(parsed.uses, parsed.variables);
    }
    for (const html of [fill('<link '), fill('<base '), fill('<style>'), `<link ${fill('rel=')}>`])
      parseHtml(html, 'https://site.test/');
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it('lists a preloaded font that no stylesheet declares', async () => {
    const response = await handleFonts(
      new Request('https://x.test/api/fonts?url=site.test'),
      async (input) =>
        String(input) === 'https://site.test/'
          ? new Response('<link rel="preload" as="font" href="/f/Brand-Regular-9f8e7d6c.woff2">', {
              headers: { 'content-type': 'text/html' },
            })
          : new Response('', { status: 404 }),
    );
    const body = (await response.json()) as any;
    expect(body.families[0]).toMatchObject({ family: 'Brand-Regular', hosts: ['site.test'] });
  });

  it('scans a page end to end', async () => {
    const pages: Record<string, Response> = {
      'https://site.test/': new Response('<link rel="stylesheet" href="/s.css">', {
        headers: { 'content-type': 'text/html' },
      }),
      'https://site.test/s.css': new Response(
        '@font-face{font-family:Inter;src:url(/i.woff2)} body{font-family:Inter}',
      ),
    };
    const response = await handleFonts(
      new Request('https://x.test/api/fonts?url=site.test'),
      async (input) => {
        const found = pages[String(input)];
        return found ?? new Response('', { status: 404 });
      },
    );
    const body = (await response.json()) as any;
    expect(body.families).toHaveLength(1);
    expect(body.families[0]).toMatchObject({ family: 'Inter', roles: ['body'], hosts: ['site.test'] });
    expect(body.stylesheets).toBe(1);
  });

  it('re-checks redirects', async () => {
    const response = await handleFonts(
      new Request('https://x.test/api/fonts?url=site.test'),
      async () => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/' } }),
    );
    expect(response.status).toBe(502);
    expect(((await response.json()) as any).error).toBe('blocked');
  });
});

describe('font file fallback', () => {
  const ask = (url: string, body: BodyInit, status = 200) =>
    handleFontFile(
      new Request(`https://x.test/api/font-file?url=${encodeURIComponent(url)}`),
      async () => new Response(body, { status }),
    );
  it('passes a real font file through', async () => {
    const response = await ask('https://cdn.test/a.woff2', new Uint8Array([0x77, 0x4f, 0x46, 0x32, 1, 2]));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('font/woff2');
  });
  it('refuses anything that is not a font', async () => {
    expect((await ask('https://cdn.test/a.woff2', '<html>')).status).toBe(415);
    expect(fontType(new Uint8Array([0, 1, 0, 0]))).toBe('font/ttf');
  });
  it('refuses private addresses and oversized files', async () => {
    expect((await ask('http://127.0.0.1/a.woff2', 'wOF2')).status).toBe(400);
    expect((await ask('https://cdn.test/a.woff2', new Uint8Array(3 * 1024 * 1024 + 1))).status).toBe(502);
    // No content-length and no end: reading must stop at the limit instead of filling the Worker's memory.
    let sent = 0;
    const endless = new ReadableStream({
      pull(controller) {
        sent += 1024 * 1024;
        controller.enqueue(new Uint8Array(1024 * 1024));
      },
    });
    expect((await ask('https://cdn.test/a.woff2', endless)).status).toBe(502);
    expect(sent).toBeLessThan(8 * 1024 * 1024);
  });
});
