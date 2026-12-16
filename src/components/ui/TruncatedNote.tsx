import { useTranslation } from 'react-i18next';
import { PREVIEW_CHARS } from '@/lib/bulk';

/** Says that a result box shows only the start of a long result. Renders nothing for short ones. */
export function TruncatedNote({ text }: { text: string }) {
  const { t, i18n } = useTranslation('common');
  if (text.length <= PREVIEW_CHARS) return null;
  const n = (value: number) => value.toLocaleString(i18n.language);
  return (
    <p className="m-0 mt-2 text-[13px] text-mu">
      {t('bulk.truncated', { shown: n(PREVIEW_CHARS), total: n(text.length) })}
    </p>
  );
}
