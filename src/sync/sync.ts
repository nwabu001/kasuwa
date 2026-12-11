/**
 * Offline-first sync between the phone's book (IndexedDB) and the trader's
 * Amplify Gen 3 backend (Postgres through the Data API).
 *
 *  1. Push: every row marked dirty is upserted. Customers go before entries so an
 *     entry never arrives before its customer.
 *  2. Pull: rows the server changed since the last cursor come down. When both
 *     sides changed a row, the later edit (updated_at) wins, on the phone here and
 *     on the server by the migration's trigger.
 *
 * The remote side is an interface so the logic is tested without a network.
 */
import type { KasuwaDB } from '../db/db'
import { getMeta, getProfile, setMeta } from '../db/repo'
import type { Customer, Entry, Profile } from '../lib/types'

export interface RemoteCustomer {
  id: string
  name: string
  phone: string | null
  note: string | null
  credit_limit_minor: number | null
  last_reminded_at: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
  server_updated_at?: string
}

export interface RemoteEntry {
  id: string
  customer_id: string
  kind: 'credit' | 'payment'
  amount_minor: number
  description: string | null
  due_date: string | null
  occurred_at: string
  source: 'voice' | 'text' | 'manual'
  raw_text: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
  server_updated_at?: string
}

export interface RemoteProfile {
  id: string
  business_name: string
  currency: string
  language: 'en' | 'pcm'
  pay_note: string
  updated_at: string
}

export interface SyncRemote {
  userId: string
  pushCustomers(rows: RemoteCustomer[]): Promise<void>
  pushEntries(rows: RemoteEntry[]): Promise<void>
  pullCustomers(since: string | null): Promise<RemoteCustomer[]>
  pullEntries(since: string | null): Promise<RemoteEntry[]>
  pushProfile(row: RemoteProfile): Promise<void>
  pullProfile(): Promise<RemoteProfile | null>
}

export interface SyncResult {
  pushed: number
  pulled: number
  at: string
}

/** Pulls overlap the last cursor by this much, so a write that committed late is not missed. */
const CURSOR_OVERLAP_MS = 2 * 60 * 1000
const BATCH = 200

// --- mapping ---------------------------------------------------------------

export function customerToRemote(c: Customer): RemoteCustomer {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone ?? null,
    note: c.note ?? null,
    credit_limit_minor: c.creditLimitMinor ?? null,
    last_reminded_at: c.lastRemindedAt ?? null,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
    deleted_at: c.deletedAt ?? null,
  }
}

export function customerFromRemote(r: RemoteCustomer): Customer {
  return {
    id: r.id,
    name: r.name,
    phone: r.phone,
    note: r.note,
    creditLimitMinor: r.credit_limit_minor == null ? null : Number(r.credit_limit_minor),
    lastRemindedAt: r.last_reminded_at,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
    deletedAt: r.deleted_at ? new Date(r.deleted_at).toISOString() : null,
    dirty: 0,
  }
}

export function entryToRemote(e: Entry): RemoteEntry {
  return {
    id: e.id,
    customer_id: e.customerId,
    kind: e.kind,
    amount_minor: e.amountMinor,
    description: e.description ?? null,
    due_date: e.dueDate ?? null,
    occurred_at: e.occurredAt,
    source: e.source,
    raw_text: e.rawText ?? null,
    created_at: e.createdAt,
    updated_at: e.updatedAt,
    deleted_at: e.deletedAt ?? null,
  }
}

export function entryFromRemote(r: RemoteEntry): Entry {
  return {
    id: r.id,
    customerId: r.customer_id,
    kind: r.kind,
    amountMinor: Number(r.amount_minor),
    description: r.description,
    dueDate: r.due_date,
    occurredAt: new Date(r.occurred_at).toISOString(),
    source: r.source,
    rawText: r.raw_text,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
    deletedAt: r.deleted_at ? new Date(r.deleted_at).toISOString() : null,
    dirty: 0,
  }
}

// --- sync ------------------------------------------------------------------

function chunks<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

function cursorFrom(rows: Array<{ server_updated_at?: string }>, prev: string | null): string | null {
  let max = prev
  for (const r of rows) if (r.server_updated_at && (!max || r.server_updated_at > max)) max = r.server_updated_at
  return max
}

function overlap(cursor: string | null): string | null {
  if (!cursor) return null
  return new Date(new Date(cursor).getTime() - CURSOR_OVERLAP_MS).toISOString()
}

async function pushTable<L extends { id: string; updatedAt: string; dirty: 0 | 1 }, R>(
  table: import('dexie').Table<L, string>,
  toRemote: (l: L) => R,
  send: (rows: R[]) => Promise<void>,
): Promise<number> {
  const dirty = await table.where('dirty').equals(1).toArray()
  for (const batch of chunks(dirty, BATCH)) {
    await send(batch.map(toRemote))
    // Clear the flag only where nothing changed while the request was in flight.
    await table.db.transaction('rw', table, async () => {
      for (const row of batch) {
        const now = await table.get(row.id)
        if (now && now.updatedAt === row.updatedAt) await table.update(row.id, { dirty: 0 } as never)
      }
    })
  }
  return dirty.length
}

async function mergeRows<L extends { id: string; updatedAt: string; dirty: 0 | 1 }>(table: import('dexie').Table<L, string>, incoming: L[]): Promise<number> {
  let changed = 0
  await table.db.transaction('rw', table, async () => {
    for (const r of incoming) {
      const local = await table.get(r.id)
      if (!local || (local.dirty === 0 && local.updatedAt !== r.updatedAt) || r.updatedAt > local.updatedAt) {
        await table.put(r)
        changed++
      } else if (local.dirty === 1 && local.updatedAt === r.updatedAt) {
        // The server already has exactly this edit.
        await table.update(r.id, { dirty: 0 } as never)
      }
    }
  })
  return changed
}

export async function syncOnce(db: KasuwaDB, remote: SyncRemote): Promise<SyncResult> {
  let pushed = 0
  let pulled = 0

  // Profile
  const profile = await getProfile(db)
  if (profile.dirty) {
    await remote.pushProfile({
      id: remote.userId,
      business_name: profile.businessName,
      currency: profile.currency,
      language: profile.language,
      pay_note: profile.payNote,
      updated_at: profile.updatedAt,
    })
    const after = await getProfile(db)
    if (after.updatedAt === profile.updatedAt) await setMeta('profile', { ...after, dirty: 0 }, db)
    pushed++
  }
  const rp = await remote.pullProfile()
  if (rp) {
    const local = await getProfile(db)
    const remoteAt = new Date(rp.updated_at).toISOString()
    if (!local.dirty && remoteAt > local.updatedAt) {
      const next: Profile = {
        businessName: rp.business_name,
        currency: rp.currency,
        language: rp.language,
        payNote: rp.pay_note ?? '',
        updatedAt: remoteAt,
        dirty: 0,
      }
      await setMeta('profile', next, db)
      pulled++
    }
  }

  // Rows: push first, customers before entries
  pushed += await pushTable(db.customers, customerToRemote, (rows) => remote.pushCustomers(rows))
  pushed += await pushTable(db.entries, entryToRemote, (rows) => remote.pushEntries(rows))

  // Then pull
  const cCursor = await getMeta<string | null>('cursor:customers', null, db)
  const rc = await remote.pullCustomers(overlap(cCursor))
  pulled += await mergeRows(db.customers, rc.map(customerFromRemote))
  await setMeta('cursor:customers', cursorFrom(rc, cCursor), db)

  const eCursor = await getMeta<string | null>('cursor:entries', null, db)
  const re = await remote.pullEntries(overlap(eCursor))
  pulled += await mergeRows(db.entries, re.map(entryFromRemote))
  await setMeta('cursor:entries', cursorFrom(re, eCursor), db)

  const at = new Date().toISOString()
  await setMeta('lastSyncedAt', at, db)
  return { pushed, pulled, at }
}
