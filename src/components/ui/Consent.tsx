import { Link } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { Icon } from './Icon';

interface ConsentCardProps {
  /** What is sent and to whom, in one or two sentences. */
  children: ReactNode;
  actionLabel: string;
  onAllow: (remember: boolean) => void;
  busy?: boolean;
  title?: string;
}

/** Shown before the first server request of a tool. */
export function ConsentCard({ children, actionLabel, onAllow, busy, title }: ConsentCardProps) {
  const { t } = useTranslation();
  const [remember, setRemember] = useState(true);
  return (
    <div className="flex flex-col gap-3 rounded-[14px] border border-warn/40 bg-warn-bg p-4 text-warn">
      <div className="flex items-center gap-2 font-head text-[15px] font-bold">
        <Icon name="cloud" size={18} />
        {title ?? t('consent.title')}
      </div>
      <p className="m-0 text-[14px] leading-relaxed text-tx">
        {children} {t('consent.nothingStored')}{' '}
        <Link to="/privacy" className="text-tx underline underline-offset-2">
          {t('consent.privacy')}
        </Link>
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => onAllow(remember)} disabled={busy}>
          {actionLabel}
        </Button>
        <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-tx">
          <input
            type="checkbox"
            className="size-4"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          {t('consent.remember')}
        </label>
      </div>
    </div>
  );
}

/** Once allowed: one quiet line with a way back. */
export function ConsentAllowed({ onRevoke }: { onRevoke: () => void }) {
  const { t } = useTranslation();
  return (
    <p className="m-0 flex items-center gap-1.5 text-[13px] text-mu">
      <Icon name="cloud" size={15} />
      {t('consent.allowed')} ·
      <button
        type="button"
        onClick={onRevoke}
        className="cursor-pointer text-tx2 underline underline-offset-2"
      >
        {t('consent.turnOff')}
      </button>
    </p>
  );
}
