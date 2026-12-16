import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: IconName;
}

interface SegmentedProps<T extends string> {
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (value: T) => void;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
  stretch?: boolean;
}

/** One-of-N choice inside a card. Buttons with aria-pressed; scrolls sideways on narrow screens. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
  size = 'md',
  stretch = false,
}: SegmentedProps<T>) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would add legend styling; a labelled group is equivalent here
    <div
      role="group"
      aria-label={label}
      className={cn(
        'scrollbar-none flex max-w-full gap-0.5 overflow-x-auto rounded-[12px] bg-sf2 p-1',
        stretch ? 'w-full' : 'w-fit',
        className,
      )}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] px-3.5 text-[14px] whitespace-nowrap transition-colors max-sm:px-2 max-sm:text-[13px]',
              size === 'sm' ? 'h-8' : 'h-9',
              stretch && 'flex-1',
              on
                ? 'bg-sf font-semibold text-tx shadow-[0_1px_2px_rgb(0_0_0/0.08)]'
                : 'font-medium text-mu hover:text-tx',
            )}
          >
            {option.icon && <Icon name={option.icon} size={16} />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

interface ChipsProps<T extends string> {
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (value: T) => void;
  label: string;
  className?: string;
}

/** Pill chips: the selected one is filled with the primary ink. */
export function Chips<T extends string>({ value, options, onChange, label, className }: ChipsProps<T>) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: labelled button group
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-2', className)}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-[14px] font-medium whitespace-nowrap',
              on ? 'border-pr bg-pr text-prf' : 'border-bd2 bg-sf text-tx hover:bg-sf2',
            )}
          >
            {option.icon && <Icon name={option.icon} size={16} />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
