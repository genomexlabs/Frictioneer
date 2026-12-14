/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Formspark form ID (set VITE_FORMSPARK_FORM_ID in Vercel / .env.local). */
  readonly VITE_FORMSPARK_FORM_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
