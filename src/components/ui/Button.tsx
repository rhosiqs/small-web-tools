import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';
import { useToast } from './Toast';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-pr text-prf border-pr hover:opacity-90',
  secondary: 'bg-sf text-tx border-bd2 hover:bg-sf2',
  ghost: 'bg-transparent text-mu border-transparent hover:bg-sf2 hover:text-tx',
  accent: 'bg-ac text-acf border-ac hover:opacity-90',
  danger: 'bg-sf text-bad border-bd2 hover:bg-bad-bg',
};

const SIZES = {
  sm: 'h-9 px-3 text-[14px] gap-1.5 rounded-[10px]',
  md: 'h-10 px-3.5 text-[14px] gap-2 rounded-[10px]',
  lg: 'h-12 px-5 text-[15px] gap-2 rounded-[12px]',
} as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: keyof typeof SIZES;
  icon?: IconName;
  iconSize?: number;
  ref?: Ref<HTMLButtonElement>;
  children?: ReactNode;
  /**
   * Why the button is disabled. With a reason, a disabled button still answers a click (and
   * hover) by saying what is missing, instead of silently doing nothing.
   */
  whyDisabled?: string;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  iconSize,
  className,
  children,
  type = 'button',
  whyDisabled,
  disabled,
  onClick,
  title,
  ...rest
}: ButtonProps) {
  const toast = useToast();
  const explained = Boolean(disabled && whyDisabled);
  return (
    <button
      type={explained ? 'button' : type}
      disabled={explained ? undefined : disabled}
      aria-disabled={explained || undefined}
      title={title ?? (explained ? whyDisabled : undefined)}
      onClick={explained ? () => toast(whyDisabled ?? '') : onClick}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap border font-semibold transition-[background-color,opacity] disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {icon && <Icon name={icon} size={iconSize ?? (size === 'lg' ? 20 : 17)} />}
      {children}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonProps, 'children' | 'icon'> {
  icon: IconName;
  label: string;
}

/** A square button with only an icon. `label` becomes its accessible name and tooltip. */
export function IconButton({ icon, label, size = 'md', className, iconSize, ...rest }: IconButtonProps) {
  const square = size === 'sm' ? 'w-9 px-0' : size === 'lg' ? 'w-12 px-0' : 'w-10 px-0';
  return (
    <Button
      aria-label={label}
      title={label}
      size={size}
      icon={icon}
      iconSize={iconSize ?? (size === 'sm' ? 16 : 18)}
      className={cn(square, className)}
      {...rest}
    />
  );
}
