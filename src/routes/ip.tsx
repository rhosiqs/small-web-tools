import { createFileRoute } from '@tanstack/react-router';
import { IpTool } from '@/tools/ip/IpTool';

export const Route = createFileRoute('/ip')({
  component: IpTool,
});
