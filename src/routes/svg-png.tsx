import { createFileRoute } from '@tanstack/react-router';
import { SvgPngTool } from '@/tools/svg-png/SvgPngTool';

export const Route = createFileRoute('/svg-png')({
  component: SvgPngTool,
});
