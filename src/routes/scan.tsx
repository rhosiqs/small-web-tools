import { createFileRoute } from '@tanstack/react-router';
import { modeSearch } from '@/lib/useMode';
import { ScanTool } from '@/tools/scan/ScanTool';

export const Route = createFileRoute('/scan')({
  validateSearch: modeSearch(['image'] as const),
  component: ScanTool,
});
