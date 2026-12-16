import { createFileRoute } from '@tanstack/react-router';
import { FontsTool } from '@/tools/fonts/FontsTool';

export const Route = createFileRoute('/fonts')({
  component: FontsTool,
});
