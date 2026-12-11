/**
 * Ledger maths: balances, what is overdue, aging, and the dashboard figures.
 *
 * Repayments are matched to the oldest unpaid credit first (first in, first out),
 * the way traders themselves think about it: "she don clear the rice, na the oil remain".
 * That lets Kasuwa say which sales are still open, which are late, and how fast each
 * customer usually pays.
 */
import { addDays, daysBetween, parseISODate, startOfDay, toISODate } from './dates'
import type { Customer, Entry } from './types'

/** Credit with no agreed date counts as late after this many days. */
export const DEFAULT_TERMS_DAYS = 14

export interface OpenCredit {
  entryId: string
  description: string | null
  occurredAt: string
  dueDate: string
  outstandingMinor: number
  daysOverdue: number
}

export interface SettledCredit {
  entryId: string
  amountMinor: number
  dueDate: string
  settledAt: string
  /** Positive means late, negative means early. */
  daysLate: number
}

export interface CustomerSummary {
  customerId: string
  balanceMinor: number
  totalCreditMinor: number
  totalPaidMinor: number
  openCredits: OpenCredit[]
  settledCredits: SettledCredit[]
  overdueMinor: number
  maxDaysOverdue: number
  nextDueDate: string | null
  lastActivityAt: string | null
  lastPaymentAt: string | null
  entryCount: number
}

function liveEntries(entries: Entry[]): Entry[] {
  return entries.filter((e) => !e.deletedAt).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.createdAt.localeCompare(b.createdAt))
}

export function dueDateOf(e: Entry): string {
  if (e.dueDate) return e.dueDate
  const d = addDays(new Date(e.occurredAt), DEFAULT_TERMS_DAYS)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function summariseCustomer(customerId: string, entries: Entry[], now = new Date()): CustomerSummary {
  const list = liveEntries(entries.filter((e) => e.customerId === customerId))
  const queue: Array<{ entry: Entry; left: number }> = []
  const settled: SettledCredit[] = []
  let credit = 0
  let paid = 0
  let advance = 0 // money paid before any credit (a deposit)
  let lastPaymentAt: string | null = null

  for (const e of list) {
    if (e.kind === 'credit') {
      credit += e.amountMinor
      let left = e.amountMinor
      if (advance > 0) {
        const use = Math.min(advance, left)
        advance -= use
        left -= use
      }
      if (left > 0) queue.push({ entry: e, left })
      else settled.push({ entryId: e.id, amountMinor: e.amountMinor, dueDate: dueDateOf(e), settledAt: e.occurredAt, daysLate: 0 })
    } else {
      paid += e.amountMinor
      lastPaymentAt = e.occurredAt
      let money = e.amountMinor
      while (money > 0 && queue.length) {
        const head = queue[0]
        const use = Math.min(money, head.left)
        head.left -= use
        money -= use
        if (head.left === 0) {
          queue.shift()
          const due = dueDateOf(head.entry)
          settled.push({
            entryId: head.entry.id,
            amountMinor: head.entry.amountMinor,
            dueDate: due,
            settledAt: e.occurredAt,
            daysLate: daysBetween(parseISODate(due), new Date(e.occurredAt)),
          })
        }
      }
      advance += money
    }
  }

  const today = startOfDay(now)
  const openCredits: OpenCredit[] = queue.map(({ entry, left }) => {
    const due = dueDateOf(entry)
    return {
      entryId: entry.id,
      description: entry.description ?? null,
      occurredAt: entry.occurredAt,
      dueDate: due,
      outstandingMinor: left,
      daysOverdue: Math.max(0, daysBetween(parseISODate(due), today)),
    }
  })
  const overdue = openCredits.filter((c) => c.daysOverdue > 0)
  const upcoming = openCredits
    .filter((c) => c.daysOverdue === 0)
    .map((c) => c.dueDate)
    .sort()

  return {
    customerId,
    balanceMinor: credit - paid,
    totalCreditMinor: credit,
    totalPaidMinor: paid,
    openCredits,
    settledCredits: settled,
    overdueMinor: overdue.reduce((s, c) => s + c.outstandingMinor, 0),
    maxDaysOverdue: overdue.reduce((m, c) => Math.max(m, c.daysOverdue), 0),
    nextDueDate: upcoming[0] ?? null,
    lastActivityAt: list.length ? list[list.length - 1].occurredAt : null,
    lastPaymentAt,
    entryCount: list.length,
  }
}

export function summariseAll(customers: Customer[], entries: Entry[], now = new Date()): Map<string, CustomerSummary> {
  const byCustomer = new Map<string, Entry[]>()
  for (const e of entries) {
    const arr = byCustomer.get(e.customerId)
    if (arr) arr.push(e)
    else byCustomer.set(e.customerId, [e])
  }
  const out = new Map<string, CustomerSummary>()
  for (const c of customers) {
    if (c.deletedAt) continue
    out.set(c.id, summariseCustomer(c.id, byCustomer.get(c.id) ?? [], now))
  }
  return out
}

export interface AgingBuckets {
  notDue: number
  late1to7: number
  late8to30: number
  late31plus: number
}

export interface DashboardSummary {
  totalOwedMinor: number
  overdueMinor: number
  customersOwing: number
  customersOverdue: number
  collectedThisWeekMinor: number
  creditThisWeekMinor: number
  collectedThisMonthMinor: number
  creditThisMonthMinor: number
  /** Share of this month's credit already collected, 0 to 1. */
  collectionRate: number | null
  aging: AgingBuckets
  dueSoon: Array<{ customerId: string; dueDate: string; outstandingMinor: number }>
  /** Money collected for each of the last 7 days, oldest first. */
  collectedByDay: Array<{ date: string; minor: number }>
}

export function dashboard(customers: Customer[], entries: Entry[], now = new Date()): DashboardSummary {
  const summaries = summariseAll(customers, entries, now)
  const liveIds = new Set(summaries.keys())
  const today = startOfDay(now)
  const weekStart = addDays(today, -6)
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
  const soonLimit = addDays(today, 3)

  const aging: AgingBuckets = { notDue: 0, late1to7: 0, late8to30: 0, late31plus: 0 }
  const dueSoon: DashboardSummary['dueSoon'] = []
  let totalOwed = 0
  let overdue = 0
  let owing = 0
  let overdueCount = 0

  for (const s of summaries.values()) {
    if (s.balanceMinor > 0) {
      totalOwed += s.balanceMinor
      owing++
    }
    if (s.overdueMinor > 0) {
      overdue += s.overdueMinor
      overdueCount++
    }
    for (const c of s.openCredits) {
      if (c.daysOverdue === 0) aging.notDue += c.outstandingMinor
      else if (c.daysOverdue <= 7) aging.late1to7 += c.outstandingMinor
      else if (c.daysOverdue <= 30) aging.late8to30 += c.outstandingMinor
      else aging.late31plus += c.outstandingMinor
      if (c.daysOverdue === 0 && parseISODate(c.dueDate) <= soonLimit) {
        dueSoon.push({ customerId: s.customerId, dueDate: c.dueDate, outstandingMinor: c.outstandingMinor })
      }
    }
  }

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const collectedByDay = days.map((d) => ({ date: toISODate(d), minor: 0, t: d.getTime() }))
  let collectedWeek = 0
  let creditWeek = 0
  let collectedMonth = 0
  let creditMonth = 0
  for (const e of entries) {
    if (e.deletedAt || !liveIds.has(e.customerId)) continue
    const day = startOfDay(new Date(e.occurredAt))
    const inWeek = day >= weekStart && day <= today
    const inMonth = day >= monthStart && day <= today
    if (e.kind === 'payment') {
      if (inWeek) {
        collectedWeek += e.amountMinor
        const slot = collectedByDay.find((x) => x.t === day.getTime())
        if (slot) slot.minor += e.amountMinor
      }
      if (inMonth) collectedMonth += e.amountMinor
    } else {
      if (inWeek) creditWeek += e.amountMinor
      if (inMonth) creditMonth += e.amountMinor
    }
  }

  dueSoon.sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  return {
    totalOwedMinor: totalOwed,
    overdueMinor: overdue,
    customersOwing: owing,
    customersOverdue: overdueCount,
    collectedThisWeekMinor: collectedWeek,
    creditThisWeekMinor: creditWeek,
    collectedThisMonthMinor: collectedMonth,
    creditThisMonthMinor: creditMonth,
    collectionRate: creditMonth > 0 ? Math.min(1, collectedMonth / creditMonth) : null,
    aging,
    dueSoon,
    collectedByDay: collectedByDay.map(({ t, minor }) => {
      const d = new Date(t)
      return { date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, minor }
    }),
  }
}
