/**
 * The real SyncRemote: the Amplify Gen 3 Data API through the official client SDK.
 * Row level security in migrations/ makes sure each call only ever sees the
 * signed-in trader's own rows.
 */
import type { BackendClient } from '../lib/backend'
import type { RemoteCustomer, RemoteEntry, RemoteProfile, SyncRemote } from './sync'

const PAGE = 1000

const CUSTOMER_COLUMNS = 'id,name,phone,note,credit_limit_minor,last_reminded_at,created_at,updated_at,deleted_at,server_updated_at'
const ENTRY_COLUMNS = 'id,customer_id,kind,amount_minor,description,due_date,occurred_at,source,raw_text,created_at,updated_at,deleted_at,server_updated_at'

export class SyncError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message)
  }
}

function check(error: { message?: string; code?: string } | null | undefined, what: string) {
  if (error) throw new SyncError(`${what}: ${error.message ?? 'failed'}`, error.code)
}

export function createRemote(client: BackendClient, userId: string): SyncRemote {
  async function pull<T>(table: string, columns: string, since: string | null): Promise<T[]> {
    const out: T[] = []
    for (let from = 0; ; from += PAGE) {
      let q = client.from(table).select(columns).order('server_updated_at', { ascending: true }).order('id', { ascending: true })
      if (since) q = q.gt('server_updated_at', since)
      const { data, error } = await q.range(from, from + PAGE - 1)
      check(error, `Reading ${table}`)
      const rows = (data ?? []) as T[]
      out.push(...rows)
      if (rows.length < PAGE) break
    }
    return out
  }

  return {
    userId,
    async pushCustomers(rows: RemoteCustomer[]) {
      if (!rows.length) return
      const { error } = await client.from('customers').upsert(rows, { onConflict: 'id' })
      check(error, 'Saving customers')
    },
    async pushEntries(rows: RemoteEntry[]) {
      if (!rows.length) return
      const { error } = await client.from('entries').upsert(rows, { onConflict: 'id' })
      check(error, 'Saving sales and payments')
    },
    pullCustomers: (since) => pull<RemoteCustomer>('customers', CUSTOMER_COLUMNS, since),
    pullEntries: (since) => pull<RemoteEntry>('entries', ENTRY_COLUMNS, since),
    async pushProfile(row: RemoteProfile) {
      const { error } = await client.from('profiles').upsert(row, { onConflict: 'id' })
      check(error, 'Saving your shop details')
    },
    async pullProfile() {
      const { data, error } = await client.from('profiles').select('id,business_name,currency,language,pay_note,updated_at').eq('id', userId).maybeSingle()
      check(error, 'Reading your shop details')
      return (data as RemoteProfile | null) ?? null
    },
  }
}
