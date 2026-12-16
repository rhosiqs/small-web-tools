import { createFileRoute } from '@tanstack/react-router';
import { CodonTool, codonFromSearch } from '@/tools/codon/CodonTool';

export const Route = createFileRoute('/codon')({
  validateSearch: (search: Record<string, unknown>): { codon?: string } => {
    const codon = codonFromSearch(
      typeof search.codon === 'string' ? search.codon.toUpperCase().replace(/T/g, 'U') : undefined,
    );
    return codon ? { codon } : {};
  },
  component: CodonTool,
});
