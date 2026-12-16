import { createFileRoute } from '@tanstack/react-router';
import { PhredTool } from '@/tools/phred/PhredTool';

export const Route = createFileRoute('/phred')({
  component: PhredTool,
});
