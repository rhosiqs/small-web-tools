import { createFileRoute } from '@tanstack/react-router';
import { oneOf } from '@/lib/useMode';
import { NumberTool } from '@/tools/number/NumberTool';

export const Route = createFileRoute('/number')({
  validateSearch: (search: Record<string, unknown>): { from?: 'roman' } => {
    const from = oneOf(search.from, ['roman'] as const);
    return from ? { from } : {};
  },
  component: NumberTool,
});
