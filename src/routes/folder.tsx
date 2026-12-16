import { createFileRoute } from '@tanstack/react-router';
import { FolderTool } from '@/tools/folder/FolderTool';

export const Route = createFileRoute('/folder')({
  component: FolderTool,
});
