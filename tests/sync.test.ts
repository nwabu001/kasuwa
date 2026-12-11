import { beforeEach, describe, expect, it } from 'vitest'
import { KasuwaDB } from '../src/db/db'
import { addCustomer, addEntry, deleteEntry, getProfile, saveProfile, updateCustomer, countDirty, importBackup, exportBackup, toCSV } from '../src/db/repo'
import { syncOnce, type RemoteCustomer, type RemoteEntry, type RemoteProfile, type SyncRemote } from '../src/sync/sync'

/** An in-memory server that behaves like the migration: last write wins, server_updated_at moves. */
class FakeServer {
  customers = new Map<string, RemoteCustomer>()
  entries = new Map<string, RemoteEntry>()
  profile: RemoteProfile | null = null
  clock = Date.UTC(2026, 11, 10, 10)
  failNext = false

  tick() {
    this.clock += 1000
    return new Date(this.clock).toISOString()
  }
  upsert<T extends { id: string; updated_at: string; server_updated_at?: string }>(map: Map<string, T>, rows: T[]) {
    if (this.failNext) {
      this.failNext = false
      throw new Error('network down')
    }
    for (const r of rows) {
      const cur = map.get(r.id)
      if (cur && r.updated_at < cur.updated_at) continue
      map.set(r.id, { ...r, server_updated_at: this.tick() })
    }
  }
  remote(userId = 'u1'): SyncRemote {
    const since = <T extends { server_updated_at?: string }>(rows: T[], s: string | null) =>
      rows.filter((r) => !s || (r.server_updated_at ?? '') > s).sort((a, b) => (a.server_updated_at ?? '').localeCompare(b.server_updated_at ?? ''))
    return {
      userId,
      pushCustomers: async (rows) => this.upsert(this.customers, rows),
      pushEntries: async (rows) => {
        for (const r of rows) if (!this.customers.has(r.customer_id)) throw new Error('foreign key')
        this.upsert(this.entries, rows)
      },
      pullCustomers: async (s) => since([...this.customers.values()], s),
      pullEntries: async (s) => since([...this.entries.values()], s),
      pushProfile: async (row) => {
        if (!this.profile || row.updated_at >= this.profile.updated_at) this.profile = row
      },
      pullProfile: async () => this.profile,
    }
  }
}

let server: FakeServer
let phoneA: KasuwaDB
let phoneB: KasuwaDB
let seq = 0

beforeEach(() => {
  server = new FakeServer()
  seq++
  phoneA = new KasuwaDB(`a-${seq}`)
  phoneB = new KasuwaDB(`b-${seq}`)
})

describe('sync', () => {
  it('uploads a book made offline and brings it to a second phone', async () => {
    const c = await addCustomer({ name: 'Mama Ngozi', phone: '08031234567' }, phoneA)
    await addEntry({ customerId: c.id, kind: 'credit', amountMinor: 4_500_000, description: '3 bags of rice' }, phoneA)
    await saveProfile({ businessName: 'Ada Provisions' }, phoneA)
    expect(await countDirty(phoneA)).toBe(3)

    const r = await syncOnce(phoneA, server.remote())
    expect(r.pushed).toBe(3)
    expect(await countDirty(phoneA)).toBe(0)
    expect(server.entries.size).toBe(1)

    await syncOnce(phoneB, server.remote())
    expect((await phoneB.customers.toArray()).map((x) => x.name)).toEqual(['Mama Ngozi'])
    expect((await phoneB.entries.toArray())[0].amountMinor).toBe(4_500_000)
    expect((await getProfile(phoneB)).businessName).toBe('Ada Provisions')
  })

  it('keeps the newer edit when both phones changed the same customer', async () => {
    const c = await addCustomer({ name: 'Emeka' }, phoneA)
    await syncOnce(phoneA, server.remote())
    await syncOnce(phoneB, server.remote())

    await updateCustomer(c.id, { name: 'Emeka (old)' }, phoneB)
    await new Promise((r) => setTimeout(r, 5))
    await updateCustomer(c.id, { name: 'Emeka Obi' }, phoneA)

    await syncOnce(phoneA, server.remote())
    await syncOnce(phoneB, server.remote())
    await syncOnce(phoneA, server.remote())

    expect((await phoneA.customers.get(c.id))?.name).toBe('Emeka Obi')
    expect((await phoneB.customers.get(c.id))?.name).toBe('Emeka Obi')
    expect(server.customers.get(c.id)?.name).toBe('Emeka Obi')
  })

  it('carries deletes across phones', async () => {
    const c = await addCustomer({ name: 'Tunde' }, phoneA)
    const e = await addEntry({ customerId: c.id, kind: 'payment', amountMinor: 1000 }, phoneA)
    await syncOnce(phoneA, server.remote())
    await syncOnce(phoneB, server.remote())
    await deleteEntry(e.id, phoneB)
    await syncOnce(phoneB, server.remote())
    await syncOnce(phoneA, server.remote())
    expect((await phoneA.entries.get(e.id))?.deletedAt).toBeTruthy()
  })

  it('keeps changes marked for upload when the network fails', async () => {
    await addCustomer({ name: 'Iya Bisi' }, phoneA)
    server.failNext = true
    await expect(syncOnce(phoneA, server.remote())).rejects.toThrow('network down')
    expect(await countDirty(phoneA)).toBe(1)
    await syncOnce(phoneA, server.remote())
    expect(await countDirty(phoneA)).toBe(0)
  })
})

describe('backup and export', () => {
  it('round-trips a backup into another phone', async () => {
    const c = await addCustomer({ name: 'Chief Okafor' }, phoneA)
    await addEntry({ customerId: c.id, kind: 'credit', amountMinor: 120_000_000 }, phoneA)
    const backup = JSON.parse(JSON.stringify(await exportBackup(phoneA)))
    const r = await importBackup(backup, phoneB)
    expect(r).toEqual({ customers: 1, entries: 1 })
    await expect(importBackup({ hello: 1 }, phoneB)).rejects.toThrow(/not a Kasuwa backup/)
  })

  it('writes a safe CSV', async () => {
    const c = await addCustomer({ name: '=HYPERLINK("x")', phone: '0803' }, phoneA)
    await addEntry({ customerId: c.id, kind: 'credit', amountMinor: 4_500_000, description: 'rice, beans' }, phoneA)
    const csv = toCSV(await phoneA.customers.toArray(), await phoneA.entries.toArray())
    const lines = csv.split('\r\n')
    expect(lines[0]).toBe('Date,Customer,Phone,Type,Amount,Goods,Due date')
    expect(lines[1]).toContain(`"'=HYPERLINK(""x"")"`)
    expect(lines[1]).toContain('"rice, beans"')
    expect(lines[1]).toContain('45000.00')
  })
})
