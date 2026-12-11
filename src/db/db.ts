/**
 * The book on the phone. IndexedDB through Dexie: every screen reads from here,
 * so Kasuwa works the same with or without a network.
 */
import Dexie, { type Table } from 'dexie'
import type { Customer, Entry } from '../lib/types'

export interface MetaRow {
  key: string
  value: unknown
}

export class KasuwaDB extends Dexie {
  customers!: Table<Customer, string>
  entries!: Table<Entry, string>
  meta!: Table<MetaRow, string>

  constructor(name = 'kasuwa') {
    super(name)
    this.version(1).stores({
      customers: 'id, name, updatedAt, dirty',
      entries: 'id, customerId, occurredAt, updatedAt, dirty',
      meta: 'key',
    })
  }
}

export const db = new KasuwaDB()
