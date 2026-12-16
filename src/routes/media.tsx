import { createFileRoute } from '@tanstack/react-router';
import { MediaTool } from '@/tools/media/MediaTool';

export const Route = createFileRoute('/media')({
  component: MediaTool,
});
