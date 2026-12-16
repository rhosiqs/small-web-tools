import { type KeyboardEvent, type ReactNode, useRef } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';

export interface TabOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: IconName;
}

interface TabsProps<T extends string> {
  value: T;
  options: readonly TabOption<T>[];
  onChange: (value: T) => void;
  label: string;
  idPrefix: string;
  className?: string;
}

/** Underline tabs for a tool's modes. Arrow keys move between tabs (roving tabindex). */
export function Tabs<T extends string>({
  value,
  options,
  onChange,
  label,
  idPrefix,
  className,
}: TabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (event: KeyboardEvent, index: number) => {
    let next = -1;
    if (event.key === 'ArrowRight') next = (index + 1) % options.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + options.length) % options.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = options.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const option = options[next];
    if (!option) return;
    onChange(option.value);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'scrollbar-none flex gap-1 overflow-x-auto overflow-y-hidden border-b border-bd',
        className,
      )}
    >
      {options.map((option, index) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${option.value}`}
            aria-selected={on}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKey(event, index)}
            className={cn(
              '-mb-px flex h-11 shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 text-[15px] font-semibold whitespace-nowrap max-sm:min-w-0 max-sm:flex-1 max-sm:shrink max-sm:justify-center max-sm:px-1.5 max-sm:text-center max-sm:text-[14px] max-sm:leading-tight max-sm:whitespace-normal',
              on ? 'border-ac text-tx' : 'border-transparent text-mu hover:text-tx',
            )}
          >
            {option.icon && <Icon name={option.icon} size={17} />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
