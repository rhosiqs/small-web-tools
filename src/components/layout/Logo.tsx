export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" aria-hidden="true" className="shrink-0">
      <rect width="56" height="56" rx="16" fill="var(--pr)" />
      <rect x="14" y="14" width="12" height="12" rx="3" fill="var(--bg)" />
      <rect x="30" y="14" width="12" height="12" rx="3" fill="var(--bg)" />
      <rect x="14" y="30" width="12" height="12" rx="3" fill="var(--bg)" />
      <rect x="30" y="30" width="12" height="12" rx="6" fill="var(--logo-dot)" />
    </svg>
  );
}
