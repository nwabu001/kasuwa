/**
 * Every change to the book goes through here, so each one is stamped with an
 * edit time and marked for the next sync.
 */
import { db as defaultDb, type KasuwaDB } from './db'
import type { Customer, Entry, EntryKind, EntrySource, Language, Profile } from '../lib/types'

export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // Fallback for very old browsers: RFC 4122 version 4 from getRandomValues.
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** A strictly increasing ISO time, so two quick edits never share a stamp. */
let lastStamp = 0
export function stamp(): string {
  const t = Math.max(Date.now(), lastStamp + 1)
  lastStamp = t
  return new Date(t).toISOString()
}

// ---------------------------------------------------------------------------
// Meta and profile
// ---------------------------------------------------------------------------

export async function getMeta<T>(key: string, fallback: T, db: KasuwaDB = defaultDb): Promise<T> {
  const row = await db.meta.get(key)
  return row ? (row.value as T) : fallback
}

export async function setMeta(key: string, value: unknown, db: KasuwaDB = defaultDb): Promise<void> {
  await db.meta.put({ key, value })
}

export const DEFAULT_PROFILE: Profile = {
  businessName: '',
  currency: 'NGN',
  language: 'en',
  payNote: '',
  updatedAt: new Date(0).toISOString(),
  dirty: 0,
}

export async function getProfile(db: KasuwaDB = defaultDb): Promise<Profile> {
  return { ...DEFAULT_PROFILE, ...(await getMeta<Partial<Profile>>('profile', DEFAULT_PROFILE, db)) }
}

export async function saveProfile(
  patch: Partial<Pick<Profile, 'businessName' | 'currency' | 'language' | 'payNote'>>,
  db: KasuwaDB = defaultDb,
): Promise<Profile> {
  const current = await getProfile(db)
  const next: Profile = { ...current, ...patch, updatedAt: stamp(), dirty: 1 }
  await setMeta('profile', next, db)
  return next
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

export interface CustomerInput {
  name: string
  phone?: string | null
  note?: string | null
  creditLimitMinor?: number | null
}

function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, 80)
}

export async function addCustomer(input: CustomerInput, db: KasuwaDB = defaultDb): Promise<Customer> {
  const now = stamp()
  const c: Customer = {
    id: newId(),
    name: cleanName(input.name),
    phone: input.phone?.trim() || null,
    note: input.note?.trim() || null,
    creditLimitMinor: input.creditLimitMinor ?? null,
    lastRemindedAt: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    dirty: 1,
  }
  if (!c.name) throw new Error('A customer needs a name')
  await db.customers.add(c)
  return c
}

export async function updateCustomer(id: string, patch: Partial<CustomerInput> & { lastRemindedAt?: string | null }, db: KasuwaDB = defaultDb): Promise<void> {
  const next: Partial<Customer> = { updatedAt: stamp(), dirty: 1 }
  if (patch.name !== undefined) {
    const name = cleanName(patch.name)
    if (!name) throw new Error('A customer needs a name')
    next.name = name
  }
  if (patch.phone !== undefined) next.phone = patch.phone?.trim() || null
  if (patch.note !== undefined) next.note = patch.note?.trim() || null
  if (patch.creditLimitMinor !== undefined) next.creditLimitMinor = patch.creditLimitMinor
  if (patch.lastRemindedAt !== undefined) next.lastRemindedAt = patch.lastRemindedAt
  await db.customers.update(id, next)
}

/** Soft delete, so the delete reaches the trader's other phones. */
export async function deleteCustomer(id: string, db: KasuwaDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.customers, db.entries, async () => {
    const now = stamp()
    await db.customers.update(id, { deletedAt: now, updatedAt: now, dirty: 1 })
    const entries = await db.entries.where('customerId').equals(id).toArray()
    for (const e of entries) {
      if (!e.deletedAt) await db.entries.update(e.id, { deletedAt: now, updatedAt: now, dirty: 1 })
    }
  })
}

export async function liveCustomers(db: KasuwaDB = defaultDb): Promise<Customer[]> {
  return (await db.customers.toArray()).filter((c) => !c.deletedAt)
}

/** Finds a customer by name (any case), or adds one. */
export async function findOrCreateCustomer(name: string, phone?: string | null, db: KasuwaDB = defaultDb): Promise<Customer> {
  const want = cleanName(name).toLowerCase()
  const found = (await liveCustomers(db)).find((c) => c.name.toLowerCase() === want)
  if (found) return found
  return addCustomer({ name, phone }, db)
}

// ---------------------------------------------------------------------------
// Entries
// ---------------------------------------------------------------------------

export interface EntryInput {
  customerId: string
  kind: EntryKind
  amountMinor: number
  description?: string | null
  dueDate?: string | null
  occurredAt?: string
  source?: EntrySource
  rawText?: string | null
}

function validateEntry(e: Pick<Entry, 'amountMinor' | 'kind'>) {
  if (!Number.isInteger(e.amountMinor) || e.amountMinor <= 0) throw new Error('The amount must be more than zero')
  if (e.kind !== 'credit' && e.kind !== 'payment') throw new Error('Unknown entry type')
}

export async function addEntry(input: EntryInput, db: KasuwaDB = defaultDb): Promise<Entry> {
  const now = stamp()
  const e: Entry = {
    id: newId(),
    customerId: input.customerId,
    kind: input.kind,
    amountMinor: input.amountMinor,
    description: input.description?.trim().slice(0, 200) || null,
    dueDate: input.kind === 'credit' ? input.dueDate || null : null,
    occurredAt: input.occurredAt ?? now,
    source: input.source ?? 'manual',
    rawText: input.rawText?.slice(0, 500) || null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    dirty: 1,
  }
  validateEntry(e)
  await db.entries.add(e)
  return e
}

export async function updateEntry(id: string, patch: Partial<EntryInput>, db: KasuwaDB = defaultDb): Promise<void> {
  const current = await db.entries.get(id)
  if (!current) throw new Error('Entry not found')
  const next: Entry = {
    ...current,
    ...patch,
    description: patch.description !== undefined ? patch.description?.trim().slice(0, 200) || null : current.description,
    updatedAt: stamp(),
    dirty: 1,
  }
  if (next.kind === 'payment') next.dueDate = null
  validateEntry(next)
  await db.entries.put(next)
}

export async function deleteEntry(id: string, db: KasuwaDB = defaultDb): Promise<void> {
  const now = stamp()
  await db.entries.update(id, { deletedAt: now, updatedAt: now, dirty: 1 })
}

export async function restoreEntry(id: string, db: KasuwaDB = defaultDb): Promise<void> {
  await db.entries.update(id, { deletedAt: null, updatedAt: stamp(), dirty: 1 })
}

// ---------------------------------------------------------------------------
// Whole book
// ---------------------------------------------------------------------------

export async function countDirty(db: KasuwaDB = defaultDb): Promise<number> {
  const [c, e] = await Promise.all([db.customers.where('dirty').equals(1).count(), db.entries.where('dirty').equals(1).count()])
  const p = await getProfile(db)
  return c + e + (p.dirty ? 1 : 0)
}

/** Marks everything for upload, used when a phone's book is first linked to an account. */
export async function markAllDirty(db: KasuwaDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.customers, db.entries, db.meta, async () => {
    await db.customers.toCollection().modify({ dirty: 1 })
    await db.entries.toCollection().modify({ dirty: 1 })
    const p = await getProfile(db)
    await setMeta('profile', { ...p, dirty: 1 }, db)
  })
}

export async function clearBook(db: KasuwaDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.customers, db.entries, db.meta, async () => {
    await db.customers.clear()
    await db.entries.clear()
    await db.meta.clear()
  })
}

/** Empties the customers and entries on this phone but keeps the shop settings. */
export async function clearLedger(db: KasuwaDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.customers, db.entries, async () => {
    await db.customers.clear()
    await db.entries.clear()
  })
}

export interface Backup {
  app: 'kasuwa'
  version: 1
  exportedAt: string
  profile: Profile
  customers: Customer[]
  entries: Entry[]
}

export async function exportBackup(db: KasuwaDB = defaultDb): Promise<Backup> {
  return {
    app: 'kasuwa',
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: await getProfile(db),
    customers: await db.customers.toArray(),
    entries: await db.entries.toArray(),
  }
}

/** Restores a backup file. Newer edits on the phone win over older ones in the file. */
export async function importBackup(data: unknown, db: KasuwaDB = defaultDb): Promise<{ customers: number; entries: number }> {
  const b = data as Partial<Backup>
  if (!b || b.app !== 'kasuwa' || !Array.isArray(b.customers) || !Array.isArray(b.entries)) {
    throw new Error('This file is not a Kasuwa backup')
  }
  let customers = 0
  let entries = 0
  await db.transaction('rw', db.customers, db.entries, async () => {
    for (const c of b.customers!) {
      if (typeof c?.id !== 'string' || typeof c?.name !== 'string') continue
      const cur = await db.customers.get(c.id)
      if (!cur || cur.updatedAt < c.updatedAt) {
        await db.customers.put({ ...c, dirty: 1 })
        customers++
      }
    }
    for (const e of b.entries!) {
      if (typeof e?.id !== 'string' || typeof e?.amountMinor !== 'number') continue
      const cur = await db.entries.get(e.id)
      if (!cur || cur.updatedAt < e.updatedAt) {
        await db.entries.put({ ...e, dirty: 1 })
        entries++
      }
    }
  })
  return { customers, entries }
}

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v)
  // Guard against spreadsheet formula injection, then quote.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function toCSV(customers: Customer[], entries: Entry[]): string {
  const names = new Map(customers.map((c) => [c.id, c]))
  const rows = [['Date', 'Customer', 'Phone', 'Type', 'Amount', 'Goods', 'Due date']]
  for (const e of [...entries].filter((x) => !x.deletedAt).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))) {
    const c = names.get(e.customerId)
    if (!c || c.deletedAt) continue
    rows.push([
      e.occurredAt.slice(0, 10),
      c.name,
      c.phone ?? '',
      e.kind === 'credit' ? 'Credit sale' : 'Payment',
      (e.amountMinor / 100).toFixed(2),
      e.description ?? '',
      e.dueDate ?? '',
    ])
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n')
}

export async function setLanguage(language: Language, db: KasuwaDB = defaultDb) {
  return saveProfile({ language }, db)
}
