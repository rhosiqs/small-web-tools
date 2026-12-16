import { createFileRoute } from '@tanstack/react-router';
import { modeSearch } from '@/lib/useMode';
import { QrTool } from '@/tools/qr/QrTool';

export const Route = createFileRoute('/qr')({
  validateSearch: modeSearch(['barcode'] as const),
  component: QrTool,
});
