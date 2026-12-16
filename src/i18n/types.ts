import type common from './common/en';
import type { ToolNamespaces } from './toolNamespaces';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: { common: typeof common } & ToolNamespaces;
    returnNull: false;
  }
}
