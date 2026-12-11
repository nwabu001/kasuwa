/**
 * The Amplify Gen 3 backend client.
 *
 * `aws amplifygen3 local run` and every Amplify deployment set AMPLIFY_BACKEND_URL
 * and AMPLIFY_BACKEND_PUBLISHABLE_KEY; vite.config.ts inlines them at build time.
 * The publishable key only grants the anon role, and row level security protects
 * every row, so both are safe in browser code. Nothing that bypasses RLS is ever
 * shipped to the browser.
 *
 * With no backend configured (for example `npm run dev` on its own) Kasuwa still
 * works fully on the phone; only backup and sync are switched off.
 */
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { backendUrl, isBackendConfigured } from './env'

export { backendUrl, isBackendConfigured }

export type BackendClient = ReturnType<typeof createClient>

let client: BackendClient | undefined

export function backend(): BackendClient {
  if (!isBackendConfigured()) throw new Error('No backend is configured for this build')
  if (!client) {
    client = createClient(backendUrl(), import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY as string)
  }
  return client
}

export interface SessionUser {
  id: string
  email: string | null
  name: string | null
}

export async function currentUser(): Promise<SessionUser | null> {
  if (!isBackendConfigured()) return null
  const { data } = await backend().auth.getSession()
  const u = data?.session?.user as { id: string; email?: string | null; name?: string | null } | undefined
  return u ? { id: u.id, email: u.email ?? null, name: u.name ?? null } : null
}

/** Turns auth errors into sentences a trader understands. */
export function authErrorMessage(error: { code?: string; status?: number; message?: string } | null | undefined): string {
  if (!error) return ''
  if (error.status === 0) return "Kasuwa can't reach the server. Check your data or Wi-Fi and try again."
  switch (error.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return 'That email and password do not match.'
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
    case 'USER_ALREADY_EXISTS':
      return 'There is already an account with this email. Sign in instead.'
    case 'PASSWORD_TOO_SHORT':
      return 'Use a password of at least 8 characters.'
    case 'INVALID_EMAIL':
      return 'Check the email address.'
    case 'EMAIL_NOT_VERIFIED':
      return 'Open the link we emailed you to confirm your address, then sign in.'
    default:
      return 'Something went wrong. Please try again.'
  }
}
