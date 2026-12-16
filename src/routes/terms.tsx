import { createFileRoute } from '@tanstack/react-router';
import { TermsPage } from '@/pages/terms/TermsPage';

export const Route = createFileRoute('/terms')({
  component: TermsPage,
});
