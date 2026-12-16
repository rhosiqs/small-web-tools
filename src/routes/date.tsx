import { createFileRoute } from '@tanstack/react-router';
import { modeSearch } from '@/lib/useMode';
import { DateTool } from '@/tools/date/DateTool';

export const Route = createFileRoute('/date')({
  validateSearch: modeSearch(['times', 'add'] as const),
  component: DateTool,
});
