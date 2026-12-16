import { createFileRoute } from '@tanstack/react-router';
import { DnaTool } from '@/tools/dna/DnaTool';

export const Route = createFileRoute('/dna')({
  component: DnaTool,
});
