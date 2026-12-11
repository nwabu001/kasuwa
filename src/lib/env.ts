/**
 * Build-time settings. Kept apart from backend.ts so the app can check whether
 * backup is set up without loading the backend client, which is only fetched
 * when someone signs in or syncs.
 */
export function backendUrl(): string {
  return (import.meta.env.AMPLIFY_BACKEND_URL as string | undefined) ?? ''
}

export function isBackendConfigured(): boolean {
  return Boolean(backendUrl() && import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY)
}
