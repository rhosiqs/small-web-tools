import { createFileRoute } from '@tanstack/react-router';
import { modeSearch } from '@/lib/useMode';
import { PasswordTool } from '@/tools/password/PasswordTool';

export const Route = createFileRoute('/password')({
  validateSearch: modeSearch(['check'] as const),
  component: PasswordTool,
});
