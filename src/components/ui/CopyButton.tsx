import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { copyText } from '@/lib/clipboard';
import { Button, type ButtonProps } from './Button';

interface CopyButtonProps extends Omit<ButtonProps, 'onClick' | 'children' | 'value'> {
  value: string | (() => string | Promise<string>);
  label?: string;
  iconOnly?: boolean;
}

/** Copies text; the icon and label swap to a check and "Copied" for 1.4 s. No toast. */
export function CopyButton({ value, label, iconOnly = false, size = 'sm', ...rest }: CopyButtonProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onClick = async () => {
    const text = typeof value === 'function' ? await value() : value;
    if (await copyText(text)) {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1400);
    }
  };
  const text = copied ? t('actions.copied') : (label ?? t('actions.copy'));
  return (
    <Button
      size={size}
      icon={copied ? 'check' : 'copy'}
      iconSize={16}
      onClick={onClick}
      aria-label={iconOnly ? text : undefined}
      title={iconOnly ? text : undefined}
      className={iconOnly ? (size === 'sm' ? 'w-9 px-0' : 'w-10 px-0') : undefined}
      whyDisabled={t('blocked.nothingToCopy')}
      {...rest}
    >
      {iconOnly ? null : <span aria-live="polite">{text}</span>}
    </Button>
  );
}
