import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';

type Tone = 'bad' | 'warn' | 'neutral' | 'ok';

const TONES: Record<Tone, string> = {
  bad: 'bg-bad-bg text-bad',
  warn: 'bg-warn-bg text-warn',
  neutral: 'bg-sf2 text-tx',
  ok: 'bg-ok-bg text-ok',
};

const ICON: Record<Tone, IconName> = { bad: 'alert', warn: 'clock', neutral: 'alert', ok: 'check' };

interface BannerProps {
  tone: Tone;
  children: ReactNode;
  icon?: IconName;
  action?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

/** Inline state line or banner: errors, offline, rate limit, permission. Never a dialog. */
export function Banner({ tone, children, icon, action, onDismiss, className }: BannerProps) {
  const { t } = useTranslation();
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={cn(
        'flex flex-wrap items-start gap-2.5 rounded-[12px] px-3.5 py-3 text-[14px] leading-snug',
        TONES[tone],
        className,
      )}
    >
      <Icon name={icon ?? ICON[tone]} size={18} className="mt-px" />
      <div className="min-w-[min(100%,13rem)] flex-1 basis-0">{children}</div>
      {action}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('actions.dismiss')}
          className="-m-1 flex size-7 cursor-pointer items-center justify-center rounded-[8px] hover:bg-black/5"
        >
          <Icon name="x" size={16} />
        </button>
      )}
    </div>
  );
}

/** One muted line where a result will appear. */
export function EmptyResult({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex min-h-14 items-center justify-center rounded-[12px] border border-dashed border-bd2 px-4 py-3 text-center text-[14px] text-mu',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn('h-4 animate-[skeleton_1.4s_ease-in-out_infinite] rounded-full bg-sf2', className)} />
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="animate-spin">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface ProgressProps {
  label: ReactNode;
  value: number;
  secondsLeft?: number | null;
  onCancel?: () => void;
}

export function Progress({ label, value, secondsLeft, onCancel }: ProgressProps) {
  const { t } = useTranslation();
  const percent = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[14px]">
        <span>{label}</span>
        <span className="text-mu tabular-nums">{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 overflow-hidden rounded-full bg-sf2"
      >
        <div className="h-full rounded-full bg-ac transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      <div className="flex min-h-7 items-center justify-between text-[13px] text-mu">
        <span>
          {secondsLeft != null && secondsLeft > 0 ? t('states.timeLeft', { seconds: secondsLeft }) : ''}
        </span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer font-medium text-tx2 hover:text-tx"
          >
            {t('actions.cancel')}
          </button>
        )}
      </div>
    </div>
  );
}
