import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  title: '更新紀錄',
  versions_one: '{{count}} 個版本',
  versions_other: '{{count}} 個版本',
  github: 'GitHub 上的版本',
  series: '版本分組',
  none: '這個版本的網站建置時沒有附上版本紀錄。',
};

export default zh;
