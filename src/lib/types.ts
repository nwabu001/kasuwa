/** The shapes Kasuwa keeps on the phone (IndexedDB). Times are ISO strings. */

export type EntryKind = 'credit' | 'payment'
export type EntrySource = 'voice' | 'text' | 'manual'
export type Language = 'en' | 'pcm'

export interface Customer {
  id: string
  name: string
  phone?: string | null
  note?: string | null
  creditLimitMinor?: number | null
  lastRemindedAt?: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
  /** 1 while this row has a change the server has not seen. */
  dirty: 0 | 1
}

export interface Entry {
  id: string
  customerId: string
  kind: EntryKind
  amountMinor: number
  description?: string | null
  dueDate?: string | null
  occurredAt: string
  source: EntrySource
  rawText?: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
  dirty: 0 | 1
}

export interface Profile {
  businessName: string
  currency: string
  language: Language
  /** How customers can pay, added to reminders. */
  payNote: string
  updatedAt: string
  dirty: 0 | 1
}
