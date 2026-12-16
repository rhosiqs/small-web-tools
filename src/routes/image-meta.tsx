import { createFileRoute } from '@tanstack/react-router';
import { ImageMetaTool } from '@/tools/image-meta/ImageMetaTool';

export const Route = createFileRoute('/image-meta')({
  component: ImageMetaTool,
});
