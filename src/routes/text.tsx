import { createFileRoute } from '@tanstack/react-router';
import { modeSearch } from '@/lib/useMode';
import { TextTool } from '@/tools/text/TextTool';

export const Route = createFileRoute('/text')({
  validateSearch: modeSearch(['slash']),
  component: TextTool,
});
