import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/ui/Icon';
import { cn } from '@/lib/cn';

export const CODE_COLOURS = [
  ['#1C1B18', 'ink'],
  ['#C2410C', 'orange'],
  ['#1D4ED8', 'blue'],
  ['#0F6E66', 'teal'],
  ['#6D28D9', 'violet'],
  ['#F2CC6B', 'yellow'],
] as const;
export const BACKGROUND_COLOURS = [
  ['#FFFFFF', 'white'],
  ['#F6F5F1', 'paper'],
  ['#FFF0C2', 'butter'],
  ['#DDEBFF', 'sky'],
  ['#1C1B18', 'ink'],
] as const;

type ColourName = (typeof CODE_COLOURS)[number][1] | (typeof BACKGROUND_COLOURS)[number][1];

interface SwatchesProps {
  label: string;
  value: string;
  colours: readonly (readonly [string, ColourName])[];
  onChange: (hex: string) => void;
  disabled?: boolean;
  aside?: ReactNode;
}

/** Round colour swatches plus a custom colour picker as the last swatch. */
export function Swatches({ label, value, colours, onChange, disabled, aside }: SwatchesProps) {
  const { t } = useTranslation('qr');
  const custom = !colours.some(([hex]) => hex.toLowerCase() === value.toLowerCase());
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <span className="text-[14px] font-medium">{label}</span>
        {aside}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a row of toggle buttons */}
      <div role="group" aria-label={label} className={cn('flex flex-wrap gap-2', disabled && 'opacity-40')}>
        {colours.map(([hex, name]) => {
          const on = hex.toLowerCase() === value.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              disabled={disabled}
              aria-label={t(`colours.${name}`)}
              title={t(`colours.${name}`)}
              aria-pressed={on}
              onClick={() => onChange(hex)}
              className={cn(
                'size-8 cursor-pointer rounded-full border border-bd2',
                on ? 'shadow-[0_0_0_2px_var(--sf),0_0_0_4px_var(--ac)]' : '',
              )}
              style={{ background: hex }}
            />
          );
        })}
        <label
          title={t('customColour')}
          className={cn(
            'relative size-8 cursor-pointer overflow-hidden rounded-full border border-bd2',
            custom ? 'shadow-[0_0_0_2px_var(--sf),0_0_0_4px_var(--ac)]' : '',
          )}
          style={{
            background: custom
              ? value
              : 'conic-gradient(#f43f5e, #f59e0b, #84cc16, #06b6d4, #6366f1, #d946ef, #f43f5e)',
          }}
        >
          <span className="sr-only">{t('customColour')}</span>
          <input
            type="color"
            disabled={disabled}
            value={value}
            onChange={(event) => onChange(event.target.value.toUpperCase())}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );
}

/** One collapsible section in the extras card. */
export function Section({
  icon,
  title,
  hint,
  open,
  children,
  last,
}: {
  icon: IconName;
  title: string;
  hint?: string;
  open?: boolean;
  children: ReactNode;
  last?: boolean;
}) {
  return (
    <details open={open} className={cn('group py-2', !last && 'border-b border-bd')}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2.5 font-head text-[16px] font-bold">
          <Icon name={icon} size={18} />
          {title}
          {hint && <span className="font-sans text-[14px] font-normal text-mu">{hint}</span>}
        </span>
        <span className="text-mu transition-transform group-open:rotate-180">
          <Icon name="chevron" size={18} />
        </span>
      </summary>
      <div className="pt-2 pb-3">{children}</div>
    </details>
  );
}

/** Tiny glyph that previews a quick style. */
export function PresetGlyph({ id }: { id: 'classic' | 'soft' | 'dots' | 'branded' }) {
  const path =
    id === 'dots'
      ? 'M1 2.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0zM6 2.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0zM1 7.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0zM6 7.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0z'
      : id === 'classic'
        ? 'M1 1h4v4H1zM5 5h4v4H5zM1 7h2v2H1zM7 1h2v2H7z'
        : 'M2 1h2a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1zM6 5h2a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z';
  const fill = id === 'dots' ? '#3B82F6' : id === 'branded' ? '#1C1B18' : 'currentColor';
  return (
    <span
      className="flex size-11 items-center justify-center rounded-[10px]"
      style={{ background: id === 'branded' ? '#FFF0C2' : 'transparent' }}
    >
      <svg viewBox="0 0 10 10" width="30" height="30" aria-hidden="true">
        <path d={path} fill={fill} />
      </svg>
    </span>
  );
}
