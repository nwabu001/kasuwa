/**
 * Sample customers so a new trader (or a judge) can see Kasuwa working at once.
 * The sample book is clearly named and can be deleted from Settings.
 */
import type { KasuwaDB } from '../db/db'
import { db as defaultDb } from '../db/db'
import { addCustomer, addEntry } from '../db/repo'
import { addDays, toISODate } from './dates'

interface DemoEntry {
  kind: 'credit' | 'payment'
  naira: number
  daysAgo: number
  dueIn?: number
  goods?: string
  said?: string
}

const DEMO: Array<{ name: string; phone: string; note?: string; entries: DemoEntry[] }> = [
  {
    name: 'Mama Ngozi',
    phone: '0803 000 0101',
    note: 'Sells rice and beans at Ogbete. Buys every week.',
    entries: [
      { kind: 'credit', naira: 30_000, daysAgo: 40, dueIn: 7, goods: '2 bags of rice' },
      { kind: 'payment', naira: 30_000, daysAgo: 34 },
      { kind: 'credit', naira: 22_500, daysAgo: 25, dueIn: 7, goods: '1 bag of beans, 1 tin of oil' },
      { kind: 'payment', naira: 22_500, daysAgo: 19 },
      {
        kind: 'credit',
        naira: 45_000,
        daysAgo: 2,
        dueIn: 5,
        goods: '3 bags of rice',
        said: 'I give Mama Ngozi 3 bags of rice on credit, 45k, she go pay next week',
      },
    ],
  },
  {
    name: 'Alhaji Musa Bello',
    phone: '0805 000 0202',
    entries: [
      { kind: 'credit', naira: 18_500, daysAgo: 30, dueIn: 7, goods: '2 cartons of indomie' },
      { kind: 'payment', naira: 10_000, daysAgo: 12 },
      { kind: 'credit', naira: 9_000, daysAgo: 11, dueIn: 3, goods: '1 crate of egg' },
    ],
  },
  {
    name: 'Emeka Obi',
    phone: '0806 000 0303',
    note: 'Pays by transfer on Fridays',
    entries: [
      { kind: 'credit', naira: 12_000, daysAgo: 9, dueIn: 14, goods: '4 litres of palm oil' },
      { kind: 'payment', naira: 5_000, daysAgo: 1, said: 'Emeka don pay 5k' },
    ],
  },
  {
    name: 'Iya Bisi',
    phone: '0807 000 0404',
    entries: [
      { kind: 'credit', naira: 14_000, daysAgo: 20, dueIn: 7, goods: '4 crates of egg' },
      { kind: 'payment', naira: 14_000, daysAgo: 13 },
      { kind: 'credit', naira: 7_000, daysAgo: 4, dueIn: 6, goods: '2 crates of egg' },
    ],
  },
  {
    name: 'Chief Okafor',
    phone: '0809 000 0505',
    entries: [{ kind: 'credit', naira: 120_000, daysAgo: 1, dueIn: 29, goods: '20 bags of cement' }],
  },
  {
    name: 'Aunty Kemi',
    phone: '0810 000 0606',
    entries: [
      { kind: 'credit', naira: 25_000, daysAgo: 15, dueIn: 10, goods: 'provisions' },
      { kind: 'payment', naira: 25_000, daysAgo: 3, said: 'Aunty Kemi transfer 25,000 give me' },
    ],
  },
]

export async function seedDemo(db: KasuwaDB = defaultDb, now = new Date()): Promise<void> {
  for (const d of DEMO) {
    const c = await addCustomer({ name: d.name, phone: d.phone, note: d.note }, db)
    for (const e of d.entries) {
      const at = addDays(now, -e.daysAgo)
      at.setHours(9 + (e.daysAgo % 8), (e.naira / 100) % 60)
      await addEntry(
        {
          customerId: c.id,
          kind: e.kind,
          amountMinor: e.naira * 100,
          description: e.goods ?? null,
          dueDate: e.kind === 'credit' && e.dueIn != null ? toISODate(addDays(at, e.dueIn)) : null,
          occurredAt: at.toISOString(),
          source: e.said ? 'voice' : 'manual',
          rawText: e.said ?? null,
        },
        db,
      )
    }
  }
}
