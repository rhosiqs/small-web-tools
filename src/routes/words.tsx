import { createFileRoute } from '@tanstack/react-router';
import { WordsTool } from '@/tools/words/WordsTool';

export const Route = createFileRoute('/words')({
  component: WordsTool,
});
