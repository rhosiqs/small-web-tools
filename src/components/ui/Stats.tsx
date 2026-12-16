import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface Stat {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  /** The headline result: tinted background and large accent value. */
  lead?: boolean;
  mono?: boolean;
}

/** A hairline grid of labelled values. The lead cell takes a wider column on large screens. */
/** `muted` greys the values when they come from an example rather than the person's input. */
export function Stats({
  items,
  className,
  live,
  muted,
}: {
  items: Stat[];
  className?: string;
  live?: boolean;
  muted?: boolean;
}) {
  const hasLead = items.some((item) => item.lead);
  return (
    <dl
      aria-live={live ? 'polite' : undefined}
      className={cn(
        'm-0 grid grid-cols-1 gap-px overflow-hidden rounded-[12px] border border-bd bg-bd sm:grid-cols-2 lg:grid-cols-(--stats-cols)',
        className,
      )}
      style={{
        ['--stats-cols' as string]: hasLead
          ? `1.4fr repeat(${items.length - 1}, minmax(0, 1fr))`
          : `repeat(${items.length}, minmax(0, 1fr))`,
      }}
    >
      {items.map((item, index) => (
        <div
          key={index}
          className={cn(
            'flex min-w-0 flex-col gap-0.5 px-3.5 py-3',
            item.lead ? 'bg-acs sm:max-lg:col-span-2' : 'bg-sf',
          )}
        >
          <dt className="text-[13px] text-tx2">{item.label}</dt>
          <dd
            className={cn(
              'm-0 font-head font-bold break-words',
              item.lead ? 'text-[30px] leading-tight text-ac' : 'text-[18px]',
              muted && (item.lead ? 'text-tx2' : 'text-mu'),
              item.mono && 'font-mono',
            )}
          >
            {item.value}
          </dd>
          {item.note && <dd className="m-0 text-[13px] text-tx2">{item.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
