/**
 * Trust: how a customer pays, from the trader's own records only.
 *
 * Informal traders decide every day who to give goods on credit. Kasuwa turns the
 * history already in the book into a plain signal ("Pays on time", "Pays late",
 * "Watch"), with the reasons, and a suggested limit based on what the customer has
 * repaid before. Nothing leaves the phone and no outside credit bureau is involved.
 */
import type { CustomerSummary } from './ledger'

export type TrustLevel = 'new' | 'reliable' | 'fair' | 'watch'

export interface Trust {
  level: TrustLevel
  /** 0 to 100, null for a new customer. */
  score: number | null
  creditsCounted: number
  onTimeCount: number
  lateCount: number
  /** Average days after the due date that credit was cleared (negative is early). */
  averageDaysLate: number | null
  /** Suggested most to give on credit at once, in minor units. */
  suggestedLimitMinor: number | null
}

const GRACE_DAYS = 3

function roundLimit(minor: number): number {
  const major = minor / 100
  const step = major >= 100_000 ? 10_000 : major >= 10_000 ? 1_000 : 500
  return Math.max(step, Math.round(major / step) * step) * 100
}

export function trustFor(s: CustomerSummary): Trust {
  const settled = s.settledCredits
  const lateOpen = s.openCredits.filter((c) => c.daysOverdue > GRACE_DAYS)
  const onTime = settled.filter((c) => c.daysLate <= GRACE_DAYS)
  const late = settled.filter((c) => c.daysLate > GRACE_DAYS)
  const counted = settled.length + lateOpen.length

  if (counted < 2) {
    // Too little history to judge. A big overdue debt still deserves a warning.
    const watch = s.maxDaysOverdue > 30
    return {
      level: watch ? 'watch' : 'new',
      score: watch ? 30 : null,
      creditsCounted: counted,
      onTimeCount: onTime.length,
      lateCount: late.length + lateOpen.length,
      averageDaysLate: settled.length ? settled[0].daysLate : null,
      suggestedLimitMinor: onTime.length ? roundLimit(Math.max(...onTime.map((c) => c.amountMinor))) : null,
    }
  }

  let score = (onTime.length / counted) * 100
  // Money that is late right now weighs more than old history.
  score -= Math.min(35, s.maxDaysOverdue * 0.75)
  // Recent behaviour counts more: the last three settled credits.
  const recent = settled.slice(-3)
  if (recent.length === 3 && recent.every((c) => c.daysLate <= GRACE_DAYS)) score += 10
  score = Math.max(0, Math.min(100, Math.round(score)))

  const level: TrustLevel = score >= 75 ? 'reliable' : score >= 50 ? 'fair' : 'watch'
  const avg = settled.length ? settled.reduce((t, c) => t + c.daysLate, 0) / settled.length : null
  const biggestOnTime = onTime.length ? Math.max(...onTime.map((c) => c.amountMinor)) : 0
  const factor = level === 'reliable' ? 1.25 : level === 'fair' ? 1 : 0.5

  return {
    level,
    score,
    creditsCounted: counted,
    onTimeCount: onTime.length,
    lateCount: late.length + lateOpen.length,
    averageDaysLate: avg == null ? null : Math.round(avg * 10) / 10,
    suggestedLimitMinor: biggestOnTime > 0 ? roundLimit(biggestOnTime * factor) : null,
  }
}
