/**
 * App-wide state: the book (live from IndexedDB), the shop profile, the signed-in
 * user, background sync and toasts.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { clearBook, countDirty, getMeta, getProfile, markAllDirty, setMeta, DEFAULT_PROFILE } from '../db/repo'
import { summariseAll, type CustomerSummary } from '../lib/ledger'
import type { Customer, Entry, Language, Profile } from '../lib/types'
import { translate, type StringKey } from '../i18n/strings'
import { isBackendConfigured } from '../lib/env'
import type { SessionUser } from '../lib/backend'
import { syncOnce } from '../sync/sync'

/** The backend client is loaded only when it is needed, so the app opens fast on slow data. */
const loadBackend = () => import('../lib/backend')
const loadRemote = () => import('../sync/remote')

export type SyncStatus = 'local' | 'idle' | 'syncing' | 'offline' | 'error'

export interface Toast {
  id: number
  message: string
  actionLabel?: string
  onAction?: () => void
}

interface AppState {
  ready: boolean
  onboarded: boolean
  profile: Profile
  lang: Language
  t: (key: StringKey, vars?: Record<string, string | number>) => string
  customers: Customer[]
  entries: Entry[]
  summaries: Map<string, CustomerSummary>
  customerById: Map<string, Customer>
  user: SessionUser | null
  authReady: boolean
  backendEnabled: boolean
  online: boolean
  syncStatus: SyncStatus
  syncError: string | null
  lastSyncedAt: string | null
  dirtyCount: number
  syncNow: () => Promise<void>
  /** Call after a successful sign-in. Returns 'conflict' when the phone holds another account's book. */
  linkAccount: (u: SessionUser, replace?: boolean) => Promise<'ok' | 'conflict'>
  signOut: () => Promise<void>
  finishOnboarding: () => Promise<void>
  toast: (message: string, action?: { label: string; onAction: () => void }) => void
  toasts: Toast[]
  dismissToast: (id: number) => void
  now: Date
}

const Ctx = createContext<AppState | null>(null)

export function useApp(): AppState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp must be used inside AppProvider')
  return v
}

export function AppProvider({ children }: { children: ReactNode }) {
  const profileRow = useLiveQuery(() => getProfile(), [])
  const onboardedRow = useLiveQuery(() => getMeta<boolean>('onboarded', false), [])
  const customersRow = useLiveQuery(() => db.customers.toArray(), [])
  const entriesRow = useLiveQuery(() => db.entries.toArray(), [])
  const lastSyncedAt = useLiveQuery(() => getMeta<string | null>('lastSyncedAt', null), []) ?? null
  const dirtyCount = useLiveQuery(() => countDirty(), []) ?? 0

  const profile = profileRow ?? DEFAULT_PROFILE
  const lang = profile.language
  const ready = profileRow !== undefined && onboardedRow !== undefined && customersRow !== undefined && entriesRow !== undefined

  // "now" ticks every minute so due dates and "x minutes ago" stay true.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  const customers = useMemo(() => (customersRow ?? []).filter((c) => !c.deletedAt), [customersRow])
  const entries = useMemo(() => (entriesRow ?? []).filter((e) => !e.deletedAt), [entriesRow])
  const summaries = useMemo(() => summariseAll(customers, entries, now), [customers, entries, now])
  const customerById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers])

  const t = useCallback((key: StringKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang])

  useEffect(() => {
    document.documentElement.lang = lang === 'pcm' ? 'pcm' : 'en'
  }, [lang])

  // ---- toasts ----
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastSeq = useRef(0)
  const dismissToast = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), [])
  const toast = useCallback(
    (message: string, action?: { label: string; onAction: () => void }) => {
      const id = ++toastSeq.current
      setToasts((ts) => [...ts.slice(-2), { id, message, actionLabel: action?.label, onAction: action?.onAction }])
      window.setTimeout(() => dismissToast(id), action ? 6000 : 3500)
    },
    [dismissToast],
  )

  // ---- auth ----
  const backendEnabled = isBackendConfigured()
  const [user, setUser] = useState<SessionUser | null>(null)
  const [authReady, setAuthReady] = useState(!backendEnabled)
  useEffect(() => {
    if (!backendEnabled) return
    let alive = true
    loadBackend()
      .then((m) => m.currentUser())
      .then(async (u) => {
        if (!alive) return
        // Only keep a session that belongs to the book on this phone.
        const owner = await getMeta<string | null>('ownerId', null)
        setUser(u && (!owner || owner === u.id) ? u : null)
      })
      .catch(() => undefined)
      .finally(() => alive && setAuthReady(true))
    return () => {
      alive = false
    }
  }, [backendEnabled])

  // ---- online ----
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  // ---- sync ----
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const inFlight = useRef(false)

  const syncNow = useCallback(async () => {
    if (!user || !backendEnabled || inFlight.current) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    inFlight.current = true
    setSyncing(true)
    try {
      const [{ backend }, { createRemote }] = await Promise.all([loadBackend(), loadRemote()])
      await syncOnce(db, createRemote(backend(), user.id))
      setSyncError(null)
    } catch (e) {
      setSyncError(e instanceof Error ? e.message : String(e))
    } finally {
      inFlight.current = false
      setSyncing(false)
    }
  }, [user, backendEnabled])

  // Sync soon after each change, when the network returns, when the app comes back
  // to the foreground, and once a minute.
  useEffect(() => {
    if (!user || dirtyCount === 0) return
    const id = window.setTimeout(() => void syncNow(), 2500)
    return () => window.clearTimeout(id)
  }, [dirtyCount, user, syncNow])
  useEffect(() => {
    if (!user) return
    void syncNow()
    const id = window.setInterval(() => void syncNow(), 60_000)
    const vis = () => document.visibilityState === 'visible' && void syncNow()
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [user, syncNow])
  useEffect(() => {
    if (online && user) void syncNow()
  }, [online, user, syncNow])

  const syncStatus: SyncStatus = !user ? 'local' : !online ? 'offline' : syncing ? 'syncing' : syncError ? 'error' : 'idle'

  const linkAccount = useCallback(async (u: SessionUser, replace = false): Promise<'ok' | 'conflict'> => {
    const owner = await getMeta<string | null>('ownerId', null)
    if (owner && owner !== u.id) {
      if (!replace) return 'conflict'
      await clearBook()
      await setMeta('onboarded', true)
    }
    if (!owner) {
      // First sign-in on this phone: the book made so far goes up to the account.
      await markAllDirty()
    }
    await setMeta('ownerId', u.id)
    await setMeta('onboarded', true)
    setUser(u)
    return 'ok'
  }, [])

  const signOut = useCallback(async () => {
    if (backendEnabled) {
      try {
        const { backend } = await loadBackend()
        await backend().auth.signOut()
      } catch {
        // Signing out locally still matters if the server cannot be reached.
      }
    }
    setUser(null)
    await clearBook()
  }, [backendEnabled])

  const finishOnboarding = useCallback(async () => {
    await setMeta('onboarded', true)
  }, [])

  const value: AppState = {
    ready,
    onboarded: Boolean(onboardedRow),
    profile,
    lang,
    t,
    customers,
    entries,
    summaries,
    customerById,
    user,
    authReady,
    backendEnabled,
    online,
    syncStatus,
    syncError,
    lastSyncedAt,
    dirtyCount,
    syncNow,
    linkAccount,
    signOut,
    finishOnboarding,
    toast,
    toasts,
    dismissToast,
    now,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
