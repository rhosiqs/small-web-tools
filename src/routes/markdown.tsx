import { createFileRoute } from '@tanstack/react-router';
import { modeSearch } from '@/lib/useMode';
import { MarkdownTool } from '@/tools/markdown/MarkdownTool';

export const Route = createFileRoute('/markdown')({
  validateSearch: modeSearch(['gh', 'code'] as const),
  component: MarkdownTool,
});
