import { cn } from '@/lib/cn';
import type { CategoryId } from '@/tools/registry';
import { Icon, type IconName } from './Icon';

const SIZES = {
  xs: { box: 'size-6 rounded-[7px]', icon: 14 },
  sm: { box: 'size-[26px] rounded-[7px]', icon: 14 },
  md: { box: 'size-9 rounded-[11px]', icon: 20 },
  lg: { box: 'size-10 rounded-[12px]', icon: 21 },
} as const;

/** Category-coloured square with the tool's icon. Colour is never the only signal: the icon carries meaning. */
export function CategoryTile({
  category,
  icon,
  size = 'lg',
  className,
}: {
  category: CategoryId;
  icon: IconName;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center', s.box, className)}
      style={{ background: `var(--cat-${category}-bg)`, color: `var(--cat-${category}-fg)` }}
    >
      <Icon name={icon} size={s.icon} />
    </span>
  );
}
