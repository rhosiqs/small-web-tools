import { createFileRoute } from '@tanstack/react-router';
import { DocMetaTool } from '@/tools/doc-meta/DocMetaTool';

export const Route = createFileRoute('/doc-meta')({
  component: DocMetaTool,
});
