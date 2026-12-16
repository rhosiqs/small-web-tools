import { createFileRoute } from '@tanstack/react-router';
import { ColorTool } from '@/tools/color/ColorTool';

export const Route = createFileRoute('/color')({
  component: ColorTool,
});
