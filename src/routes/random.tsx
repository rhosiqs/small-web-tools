import { createFileRoute } from '@tanstack/react-router';
import { modeSearch } from '@/lib/useMode';
import { RandomTool } from '@/tools/random/RandomTool';

export const Route = createFileRoute('/random')({
  validateSearch: modeSearch(['shuffle'] as const),
  component: RandomTool,
});
