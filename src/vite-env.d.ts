/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

declare const __APP_VERSION__: string

interface ImportMetaEnv {
  readonly AMPLIFY_BACKEND_URL: string
  readonly AMPLIFY_BACKEND_PUBLISHABLE_KEY: string
}
