import { createFileRoute } from '@tanstack/react-router';
import { CodonTool } from '@/tools/codon/CodonTool';

// Kept here, not imported from the tool, so the search check does not pull the tool into the entry chunk.
const CODON = /^[UCAG]{1,3}$/;

export const Route = createFileRoute('/codon')({
  validateSearch: (search: Record<string, unknown>): { codon?: string } => {
    const codon = typeof search.codon === 'string' ? search.codon.toUpperCase().replace(/T/g, 'U') : '';
    return CODON.test(codon) ? { codon } : {};
  },
  component: CodonTool,
});
