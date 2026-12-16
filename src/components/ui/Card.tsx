import type { HTMLAttributes, ReactNode, Ref } from 'react';
import { cn } from '@/lib/cn';

export function Card({ className, ...rest }: HTMLAttributes<HTMLElement> & { ref?: Ref<HTMLElement> }) {
  return (
    <section
      className={cn('min-w-0 rounded-[16px] border border-bd bg-sf p-4 sm:p-5', className)}
      {...rest}
    />
  );
}

interface CardHeaderProps {
  title: ReactNode;
  id?: string;
  actions?: ReactNode;
  className?: string;
  as?: 'h2' | 'h3' | 'label';
  htmlFor?: string;
}

/** Card title row: title on the left, small actions on the right, 40px tall so rows align across cards. */
export function CardHeader({ title, id, actions, className, as = 'h2', htmlFor }: CardHeaderProps) {
  const Tag = as;
  return (
    <div className={cn('mb-3 flex min-h-9 items-center justify-between gap-3', className)}>
      <Tag
        id={id}
        htmlFor={as === 'label' ? htmlFor : undefined}
        className="m-0 font-head text-[16px] font-bold"
      >
        {title}
      </Tag>
      {actions && <div className="flex items-center gap-1.5">{actions}</div>}
    </div>
  );
}
