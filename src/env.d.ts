/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

declare module 'virtual:changelog' {
  const releases: import('../scripts/changelog').Release[];
  export default releases;
}
