import { type ComponentProps, type ReactNode, type SelectHTMLAttributes, useId } from 'react';
import { bulkClass } from '@/lib/bulk';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

export const controlClass =
  'w-full min-w-0 rounded-[10px] border border-bd2 bg-sf px-3 text-[15px] text-tx outline-none transition-[border-color,box-shadow] focus:border-ac focus:shadow-[0_0_0_3px_var(--acs)] aria-[invalid=true]:border-bad disabled:opacity-60';

export function Input({ className, ...rest }: ComponentProps<'input'>) {
  return <input className={cn(controlClass, 'h-10', className)} {...rest} />;
}

export function Textarea({ className, ...rest }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        controlClass,
        'block min-h-40 resize-y px-3.5 py-3 leading-relaxed',
        className,
        typeof rest.value === 'string' && bulkClass(rest.value),
      )}
      {...rest}
    />
  );
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <select className={cn(controlClass, 'h-10 cursor-pointer appearance-none pr-9')} {...rest}>
        {children}
      </select>
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-mu">
        <Icon name="chevron" size={16} />
      </span>
    </div>
  );
}

interface FieldProps {
  label: ReactNode;
  children: (id: string, describedBy: string | undefined) => ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  aside?: ReactNode;
  className?: string;
}

/** Label + control + one line of hint or error. The error replaces the hint and is announced. */
export function Field({ label, children, hint, error, aside, className }: FieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <div className="flex min-h-5 flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-tx2">
          {label}
        </label>
        {aside}
      </div>
      {children(id, note ? noteId : undefined)}
      {note && (
        <p
          id={noteId}
          role={error ? 'alert' : undefined}
          className={cn('m-0 flex items-start gap-1.5 text-[12.5px]', error ? 'text-bad' : 'text-mu')}
        >
          {error && <Icon name="alert" size={14} className="mt-px" />}
          {note}
        </p>
      )}
    </div>
  );
}

interface CheckProps extends Omit<ComponentProps<'input'>, 'type' | 'onChange'> {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Check({ label, checked, onChange, className, ...rest }: CheckProps) {
  return (
    <label
      className={cn(
        'inline-flex cursor-pointer items-center gap-2 text-[14px] text-tx2 select-none',
        className,
      )}
    >
      <input
        type="checkbox"
        className="size-4 cursor-pointer"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        {...rest}
      />
      {label}
    </label>
  );
}
