import { ICONS, type IconName } from './icons';

export type { IconName };

interface IconProps {
  name: IconName;
  size?: number;
  stroke?: number;
  className?: string;
}

/** Renders one of the app's own 24px stroke icons. Always decorative: label the control, not the icon. */
export function Icon({ name, size = 20, stroke = 2, className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className ? `shrink-0 ${className}` : 'shrink-0'}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: static, trusted icon markup bundled with the app
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}
