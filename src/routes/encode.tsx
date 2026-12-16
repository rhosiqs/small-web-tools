import { createFileRoute } from '@tanstack/react-router';
import { modeSearch } from '@/lib/useMode';
import { EncodeTool } from '@/tools/encode/EncodeTool';

export const Route = createFileRoute('/encode')({
  validateSearch: modeSearch(['base64', 'url', 'unicode', 'hex']),
  component: EncodeTool,
});
