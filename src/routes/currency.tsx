import { createFileRoute } from '@tanstack/react-router';
import { CurrencyTool } from '@/tools/currency/CurrencyTool';

export const Route = createFileRoute('/currency')({
  component: CurrencyTool,
});
