/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BACKEND_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module '*.ico' {
  const src: string
  export default src
}

declare module '*.avif' {
  const src: string
  export default src
}
