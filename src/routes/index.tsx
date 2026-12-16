import { createFileRoute } from '@tanstack/react-router';
import { HomePage } from '@/components/layout/HomePage';

export const Route = createFileRoute('/')({
  component: HomePage,
});
