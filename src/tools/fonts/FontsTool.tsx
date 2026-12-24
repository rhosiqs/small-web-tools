import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToolPage } from '@/components/layout/ToolPage';
import { Banner, Skeleton, Spinner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { Input } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { registerStrings } from '@/i18n';
import { type ApiFailure, getJson } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useServerConsent } from '@/lib/consent';
import type { FontFaceInfo, FontFamilyInfo, FontsResponse } from '@/shared/api';
import {
  familyCss,
  heaviest,
  isVariable,
  scriptsOf,
  similarFonts,
  specimenUrl,
  weightChips,
} from './describe';
import en from './i18n/en';
import zh from './i18n/zh-TW';
import { facesForText, fileNameOf, isSplit, sampleOf } from './pickFaces';

registerStrings('fonts', en, zh);

const EXAMPLES = ['github.com', 'vercel.com'];
const ROLE_PILL = {
  headings: 'bg-ok-bg text-ok',
  body: 'bg-ok-bg text-ok',
  code: 'bg-sf2 text-tx2',
} as const;

export function looksLikeSite(text: string) {
  const value = text.trim();
  if (!value) return false;
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.');
  } catch {
    return false;
  }
}

type Preview = {
  /** The CSS family that holds the loaded files. */
  name: string;
  status: 'loading' | 'ready' | 'missing' | 'blocked';
};

/**
 * Loads a family's files into the page under a private name, one by one as texts need them. Each
 * loads straight from its host first; when the host refuses cross-origin use (no CORS), it and the
 * host's later files are fetched through our server.
 */
function fontLoader(family: FontFamilyInfo) {
  const name = `swt-preview-${family.family.replace(/[^a-z0-9]/gi, '')}-${Math.random().toString(36).slice(2, 7)}`;
  const files = new Map<FontFaceInfo, Promise<boolean>>();
  const shown: FontFace[] = [];
  const refused = new Set<string>();
  let closed = false;

  const add = async (face: FontFaceInfo, url: string) => {
    const descriptor: FontFaceDescriptors = { weight: face.weight, style: face.style };
    if (face.unicodeRange) descriptor.unicodeRange = face.unicodeRange;
    const font = await new FontFace(name, `url(${JSON.stringify(url)})`, descriptor).load();
    if (closed) return;
    document.fonts.add(font);
    shown.push(font);
  };
  const fetchFile = async (face: FontFaceInfo) => {
    const { host } = new URL(face.url);
    if (!refused.has(host)) {
      try {
        await add(face, face.url);
        return true;
      } catch {
        refused.add(host);
      }
    }
    try {
      await add(face, `/api/font-file?url=${encodeURIComponent(face.url)}`);
      return true;
    } catch {
      return false;
    }
  };

  return {
    name,
    /** Resolves to whether every file loaded. A file that failed is tried again next time. */
    async load(faces: FontFaceInfo[]) {
      const loaded = await Promise.all(
        faces.map((face) => {
          const file = files.get(face) ?? fetchFile(face);
          files.set(face, file);
          return file.then((ok) => {
            if (!ok) files.delete(face);
            return ok;
          });
        }),
      );
      return loaded.every(Boolean);
    },
    close() {
      closed = true;
      for (const font of shown) document.fonts.delete(font);
    },
  };
}

/** Load what a family needs to show a text at a weight. */
function usePreview(family: FontFamilyInfo, text: string, weight: number): Preview {
  const [preview, setPreview] = useState<Preview>({ name: '', status: 'loading' });
  const loader = useRef<ReturnType<typeof fontLoader> | null>(null);
  useEffect(() => {
    const current = fontLoader(family);
    loader.current = current;
    return () => current.close();
  }, [family]);
  useEffect(() => {
    const current = loader.current;
    if (!current) return;
    let live = true;
    const { faces, missing } = facesForText(family.faces, text, weight);
    const embedded = family.faces.every((face) => face.url === 'data:');
    void current.load(faces).then((ok) => {
      if (!live) return;
      const status = embedded || !ok ? 'blocked' : missing ? 'missing' : 'ready';
      setPreview({ name: current.name, status });
    });
    return () => {
      live = false;
    };
  }, [family, text, weight]);
  return preview;
}

const SAMPLE_TEXT = 'Small tools, big help 123';

export function FontsTool() {
  const { t } = useTranslation(['fonts', 'common']);
  const consent = useServerConsent('fonts');
  const [text, setText] = useState('');
  const [result, setResult] = useState<FontsResponse | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [sample, setSample] = useState('');
  // Set when someone presses scan with an empty or unusable address; cleared as they type.
  const [missing, setMissing] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const valid = !text.trim() || looksLikeSite(text);

  const scan = async (value = text) => {
    if (!looksLikeSite(value)) {
      setMissing(true);
      field.current?.focus();
      return;
    }
    if (!consent.allowed) consent.allow(true);
    setBusy(true);
    setFailure(null);
    const response = await getJson<FontsResponse>(`/api/fonts?url=${encodeURIComponent(value.trim())}`);
    setBusy(false);
    if (response.ok) setResult(response.data);
    else setFailure(response.failure);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void scan();
  };

  const host = result ? new URL(result.page).host : '';
  const css = useMemo(() => (result ? familyCss(result.families) : ''), [result]);

  const failureText = failure
    ? failure.kind === 'offline'
      ? t('common:states.offline')
      : failure.kind === 'rate-limited'
        ? t('common:states.rateLimited', { seconds: failure.seconds })
        : failure.kind === 'no-server'
          ? t('common:states.noServer')
          : failure.kind === 'network'
            ? t('common:states.networkError')
            : failure.code && failure.code in en.errors
              ? t(`errors.${failure.code as keyof typeof en.errors}`)
              : t('common:states.serverError')
    : '';

  return (
    <ToolPage id="fonts">
      <section className="flex flex-col gap-2.5 rounded-[16px] border border-bd bg-sf p-4 sm:p-5">
        <form className="flex gap-2" onSubmit={submit}>
          <Input
            ref={field}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setMissing(false);
            }}
            placeholder={t('placeholder')}
            aria-label={t('address')}
            aria-invalid={!valid || missing}
            aria-describedby={!valid || missing ? 'fonts-error' : undefined}
            inputMode="url"
            autoComplete="url"
            spellCheck={false}
            className="h-12 flex-1 text-[17px]"
          />
          {consent.allowed && (
            <Button type="submit" variant="primary" size="lg" disabled={busy} className="h-12 px-5.5">
              {busy ? t('scanning') : t('scan')}
            </Button>
          )}
        </form>
        {(!valid || missing) && (
          <p id="fonts-error" role="alert" className="m-0 flex items-center gap-1.5 text-[13px] text-bad">
            <Icon name="alert" size={14} />
            {text.trim() ? t('invalid') : t('needAddress')}
          </p>
        )}
        {consent.allowed ? (
          <p className="m-0 flex flex-wrap items-center gap-x-1 text-[13px] text-mu">
            {t('limits')} {t('try')}
            {EXAMPLES.map((example, index) => (
              <span key={example}>
                {index > 0 && '· '}
                <button
                  type="button"
                  className="cursor-pointer text-tx2 underline underline-offset-2"
                  onClick={() => {
                    setText(example);
                    void scan(example);
                  }}
                >
                  {example}
                </button>
              </span>
            ))}
            {busy && (
              <span className="ml-auto flex items-center gap-2">
                <Spinner size={14} />
                {t('scanning')}
              </span>
            )}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-[12px] bg-warn-bg px-3 py-2.5 text-[14px] text-warn">
            <Icon name="cloud" size={18} />
            <span className="min-w-60 flex-1 text-tx">{t('consentText')}</span>
            <Button variant="primary" size="sm" disabled={busy} onClick={() => scan()}>
              {t('allow')}
            </Button>
          </div>
        )}
      </section>

      {failure && (
        <Banner
          tone="bad"
          className="mt-4"
          action={
            <Button size="sm" onClick={() => scan()}>
              {t('common:actions.retry')}
            </Button>
          }
        >
          {failureText}
        </Banner>
      )}

      {busy && !result && <Skeleton className="mt-4 h-72" />}

      {result && (
        <div className={cn('mt-4 flex flex-col gap-3', busy && 'opacity-60')} aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 font-head text-[16px] font-bold">
              {t('summary', {
                families: t('familyCount', { count: result.families.length }),
                host,
              })}
            </h2>
            <div className="flex items-center gap-1.5">
              <label htmlFor="font-sample" className="text-[13px] text-mu">
                {t('previewText')}
              </label>
              <Input
                id="font-sample"
                value={sample}
                placeholder={SAMPLE_TEXT}
                onChange={(event) => setSample(event.target.value)}
                className="h-9 w-72 text-[14px] max-sm:w-44"
              />
              <CopyButton value={css} size="md" variant="secondary" label={t('copyCss')} disabled={!css} />
            </div>
          </div>
          {result.truncated && <Banner tone="warn">{t('truncated')}</Banner>}
          {result.families.length === 0 ? (
            <p className="m-0 rounded-[16px] border-[1.5px] border-dashed border-bd2 p-5 text-[14px] text-mu">
              {t('none')}
            </p>
          ) : (
            <ul className="m-0 grid list-none gap-px overflow-hidden rounded-[16px] border border-bd bg-bd p-0">
              {result.families.map((family) => (
                <FamilyRow
                  key={family.family}
                  family={family}
                  sample={sample.trim() || SAMPLE_TEXT}
                  pageHost={host}
                />
              ))}
            </ul>
          )}
          <p className="m-0 text-[13px] text-mu">{t('footnote')}</p>
        </div>
      )}
    </ToolPage>
  );
}

function FamilyRow({
  family,
  sample,
  pageHost,
}: {
  family: FontFamilyInfo;
  sample: string;
  pageHost: string;
}) {
  const { t } = useTranslation('fonts');
  const weight = heaviest(family.faces) >= 700 && family.roles.includes('headings') ? 700 : 400;
  const preview = usePreview(family, sample, weight);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const variable = family.faces.some(isVariable);
  const formats = [...new Set(family.faces.map((face) => face.format.toUpperCase()))].join(', ');
  const scripts = scriptsOf(family.faces);
  const range = family.faces.find(isVariable)?.weight.replace(/\s+/, '–');
  const source = [
    family.hosts.join(', ') || t('inline'),
    family.hosts.includes(pageHost) ? t('selfHosted') : '',
    variable ? t('variable') : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const formatLine = [formats, variable && range ? t('variableRange', { range }) : '', scripts.join(', ')]
    .filter(Boolean)
    .join(' · ');

  return (
    <li className="grid items-center gap-5 bg-sf p-4 lg:grid-cols-[260px_minmax(0,1fr)_300px]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="m-0 text-[17px] font-bold">{family.family}</h3>
          {family.roles.map((role) => (
            <span
              key={role}
              className={cn('rounded-full px-2 py-0.5 text-[12px] font-semibold', ROLE_PILL[role])}
            >
              {t(`roles.${role}`)}
            </span>
          ))}
        </div>
        <div className="mt-1 truncate text-[13px] text-mu">{source}</div>
        <div className="mt-2 flex flex-wrap gap-1">
          {weightChips(family.faces).map((chip) => (
            <span key={chip} className="rounded-full bg-sf2 px-2 py-0.5 font-mono text-[12px] text-tx2">
              {chip}
            </span>
          ))}
        </div>
      </div>
      <div className="min-w-0">
        <div
          className={cn('truncate text-[34px] leading-tight', preview.status !== 'ready' && 'text-mu')}
          style={{
            fontFamily: `${preview.name ? `'${preview.name}', ` : ''}'${family.family}', sans-serif`,
            fontWeight: weight,
          }}
        >
          {sample}
        </div>
        {(preview.status === 'blocked' || preview.status === 'missing') && (
          <div className="text-[12px] text-mu">
            {t(preview.status === 'blocked' ? 'previewBlocked' : 'previewMissing')}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1 text-[13px]">
        <span className="text-mu">{formatLine}</span>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          className="flex min-h-6 cursor-pointer items-center gap-1 self-start text-left font-semibold hover:underline"
        >
          <Icon name="chevron" size={14} className={cn('transition-transform', !open && '-rotate-90')} />
          {t(isSplit(family.faces) ? 'splitCount' : 'fileCount', { count: family.faces.length })}
        </button>
        <span className="text-mu">{t('similar')}</span>
        <span className="flex flex-wrap gap-1.5">
          {similarFonts(family.family).map((name) => (
            <a
              key={name}
              href={specimenUrl(name)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-full border border-bd2 px-2.5 text-[13px] font-medium hover:bg-sf2"
            >
              {name}
              <Icon name="external" size={13} />
            </a>
          ))}
        </span>
      </div>
      {open && (
        <FileList id={listId} family={family} inPreview={facesForText(family.faces, sample, weight).faces} />
      )}
    </li>
  );
}

/** Every file of a family. The ones the preview text needs come first, so typing a character finds its file. */
function FileList({
  id,
  family,
  inPreview,
}: {
  id: string;
  family: FontFamilyInfo;
  inPreview: FontFaceInfo[];
}) {
  const { t } = useTranslation('fonts');
  const files = [...inPreview, ...family.faces.filter((face) => !inPreview.includes(face))];
  return (
    <ul
      id={id}
      aria-label={t('filesOf', { family: family.family })}
      className="m-0 max-h-80 list-none overflow-y-auto rounded-[12px] border border-bd p-0 lg:col-span-3"
    >
      {files.map((face) => {
        const embedded = face.url === 'data:';
        const name = embedded ? t('inline') : fileNameOf(face.url);
        const holds = sampleOf(face.unicodeRange);
        return (
          <li
            key={`${face.url}|${face.weight}|${face.style}`}
            className="grid min-h-10 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-bd border-b px-3 py-1 text-[13px] last:border-b-0 sm:grid-cols-[minmax(0,1fr)_190px_90px_80px_36px]"
          >
            <span className="truncate font-mono text-[12.5px]" title={embedded ? undefined : face.url}>
              {name}
            </span>
            <span className="truncate text-mu max-sm:col-start-1 max-sm:row-start-2">
              {holds && `${holds}…`}
            </span>
            <span className="font-mono text-[12px] text-tx2 max-sm:hidden">{weightChips([face])[0]}</span>
            <span className="max-sm:hidden">
              {inPreview.includes(face) && (
                <span className="whitespace-nowrap rounded-full bg-ok-bg px-2 py-0.5 text-[12px] font-semibold text-ok">
                  {t('inPreview')}
                </span>
              )}
            </span>
            {!embedded && (
              <a
                href={face.url}
                download={name}
                target="_blank"
                rel="noreferrer"
                title={t('download')}
                aria-label={t('downloadFile', { name })}
                className="flex size-9 items-center justify-center rounded-[10px] text-tx2 hover:bg-sf2 hover:text-tx max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1"
              >
                <Icon name="download" size={17} />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
