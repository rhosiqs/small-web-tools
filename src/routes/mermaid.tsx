import { createFileRoute } from '@tanstack/react-router';
import { MermaidTool } from '@/tools/mermaid/MermaidTool';

export const Route = createFileRoute('/mermaid')({
  component: MermaidTool,
});
