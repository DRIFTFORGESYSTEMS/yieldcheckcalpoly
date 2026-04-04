/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_YIELDLIST_ADMIN_PIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "*.md?raw" {
  const src: string;
  export default src;
}
