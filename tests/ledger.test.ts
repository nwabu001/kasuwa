import { describe, expect, it } from 'vitest'
import { dashboard, summariseCustomer } from '../src/lib/ledger'
import { trustFor } from '../src/lib/trust'
import { buildReminder, normalisePhone, smsLink, whatsappLink } from '../src/lib/reminders'
import { formatMoney, formatMoneyShort, parseAmountInput } from '../src/lib/money'
import type { Customer, Entry } from '../src/lib/types'

const NOW = new Date(2026, 11, 10, 12, 0, 0)
let n = 0
function entry(customerId: string, kind: Entry['kind'], naira: number, day: string, dueDate?: string): Entry {
  n++
  const at = new Date(`${day}T09:00:00`).toISOString()
  return {
    id: `e${n}`,
    customerId,
    kind,
    amountMinor: naira * 100,
    dueDate: dueDate ?? null,
    occurredAt: at,
    source: 'manual',
    createdAt: at,
    updatedAt: at,
    dirty: 0,
  }
}
function customer(id: string, name: string): Customer {
  return { id, name, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), dirty: 0 }
}

describe('summariseCustomer', () => {
  it('matches repayments to the oldest credit first', () => {
    const es = [
      entry('c1', 'credit', 10_000, '2026-11-01', '2026-11-08'),
      entry('c1', 'credit', 20_000, '2026-11-20', '2026-12-20'),
      entry('c1', 'payment', 15_000, '2026-11-10'),
    ]
    const s = summariseCustomer('c1', es, NOW)
    expect(s.balanceMinor).toBe(15_000_00)
    expect(s.settledCredits).toHaveLength(1)
    expect(s.settledCredits[0].daysLate).toBe(2)
    expect(s.openCredits).toEqual([expect.objectContaining({ outstandingMinor: 15_000_00, daysOverdue: 0, dueDate: '2026-12-20' })])
    expect(s.overdueMinor).toBe(0)
    expect(s.nextDueDate).toBe('2026-12-20')
  })

  it('marks late credit and uses 14-day terms when no date was agreed', () => {
    const es = [entry('c1', 'credit', 5_000, '2026-11-01')]
    const s = summariseCustomer('c1', es, NOW)
    expect(s.openCredits[0].dueDate).toBe('2026-11-15')
    expect(s.overdueMinor).toBe(5_000_00)
    expect(s.maxDaysOverdue).toBe(25)
  })

  it('ignores deleted entries and handles advance payments', () => {
    const del = { ...entry('c1', 'credit', 99_000, '2026-11-01'), deletedAt: NOW.toISOString() }
    const es = [del, entry('c1', 'payment', 2_000, '2026-11-02'), entry('c1', 'credit', 5_000, '2026-11-03')]
    const s = summariseCustomer('c1', es, NOW)
    expect(s.balanceMinor).toBe(3_000_00)
    expect(s.openCredits[0].outstandingMinor).toBe(3_000_00)
    expect(s.entryCount).toBe(2)
  })

  it('shows a negative balance when the customer paid ahead', () => {
    const s = summariseCustomer('c1', [entry('c1', 'payment', 1_000, '2026-12-01')], NOW)
    expect(s.balanceMinor).toBe(-1_000_00)
  })
})

describe('trustFor', () => {
  it('calls a customer with little history new', () => {
    const s = summariseCustomer('c1', [entry('c1', 'credit', 5_000, '2026-12-01')], NOW)
    expect(trustFor(s).level).toBe('new')
  })

  it('rewards on-time repayment and suggests a limit', () => {
    const es = [
      entry('c1', 'credit', 10_000, '2026-10-01', '2026-10-08'),
      entry('c1', 'payment', 10_000, '2026-10-07'),
      entry('c1', 'credit', 20_000, '2026-10-15', '2026-10-22'),
      entry('c1', 'payment', 20_000, '2026-10-22'),
      entry('c1', 'credit', 12_000, '2026-11-01', '2026-11-08'),
      entry('c1', 'payment', 12_000, '2026-11-08'),
    ]
    const t = trustFor(summariseCustomer('c1', es, NOW))
    expect(t.level).toBe('reliable')
    expect(t.onTimeCount).toBe(3)
    expect(t.suggestedLimitMinor).toBe(25_000_00)
  })

  it('warns about a customer who pays late and owes now', () => {
    const es = [
      entry('c1', 'credit', 10_000, '2026-09-01', '2026-09-08'),
      entry('c1', 'payment', 10_000, '2026-10-01'),
      entry('c1', 'credit', 10_000, '2026-10-05', '2026-10-12'),
    ]
    const t = trustFor(summariseCustomer('c1', es, NOW))
    expect(t.level).toBe('watch')
    expect(t.lateCount).toBe(2)
  })
})

describe('dashboard', () => {
  it('adds up what is owed, overdue and collected', () => {
    const customers = [customer('a', 'Mama Ngozi'), customer('b', 'Emeka'), { ...customer('x', 'Gone'), deletedAt: NOW.toISOString() }]
    const es = [
      entry('a', 'credit', 45_000, '2026-12-01', '2026-12-12'),
      entry('a', 'payment', 5_000, '2026-12-09'),
      entry('b', 'credit', 8_000, '2026-11-01', '2026-11-10'),
      entry('x', 'credit', 1_000_000, '2026-12-01'),
    ]
    const d = dashboard(customers, es, NOW)
    expect(d.totalOwedMinor).toBe(48_000_00)
    expect(d.overdueMinor).toBe(8_000_00)
    expect(d.customersOwing).toBe(2)
    expect(d.customersOverdue).toBe(1)
    expect(d.collectedThisWeekMinor).toBe(5_000_00)
    expect(d.creditThisMonthMinor).toBe(45_000_00)
    expect(d.aging.late8to30).toBe(8_000_00)
    expect(d.dueSoon).toEqual([{ customerId: 'a', dueDate: '2026-12-12', outstandingMinor: 40_000_00 }])
    expect(d.collectedByDay).toHaveLength(7)
    expect(d.collectedByDay.find((x) => x.date === '2026-12-09')?.minor).toBe(5_000_00)
  })
})

describe('money', () => {
  it('formats', () => {
    expect(formatMoney(4_500_000)).toBe('₦45,000')
    expect(formatMoney(4_500_050)).toBe('₦45,000.50')
    expect(formatMoney(-100_00, 'GHS')).toBe('-GH₵100')
    expect(formatMoneyShort(4_500_000)).toBe('₦45k')
    expect(formatMoneyShort(120_000_000)).toBe('₦1.2m')
  })
  it('parses typed amounts', () => {
    expect(parseAmountInput('45k')).toBe(4_500_000)
    expect(parseAmountInput('₦45,000')).toBe(4_500_000)
    expect(parseAmountInput('1.5m')).toBe(150_000_000)
    expect(parseAmountInput('12.50')).toBe(1_250)
    expect(parseAmountInput('abc')).toBeNull()
    expect(parseAmountInput('0')).toBeNull()
  })
})

describe('reminders', () => {
  it('normalises Nigerian phone numbers', () => {
    expect(normalisePhone('0803 123 4567')).toBe('2348031234567')
    expect(normalisePhone('+233 24 123 4567')).toBe('233241234567')
    expect(normalisePhone('8031234567')).toBe('2348031234567')
    expect(normalisePhone('12')).toBeNull()
    expect(normalisePhone('')).toBeNull()
  })
  it('builds WhatsApp and SMS links', () => {
    expect(whatsappLink('08031234567', 'hi there')).toBe('https://wa.me/2348031234567?text=hi%20there')
    expect(whatsappLink(null, 'x')).toBe('https://wa.me/?text=x')
    expect(smsLink('08031234567', 'a&b')).toBe('sms:+2348031234567?body=a%26b')
  })
  it('writes a Pidgin reminder with the amount and date', () => {
    const t = buildReminder({
      customerName: 'Mama Ngozi',
      balanceMinor: 4_500_000,
      currency: 'NGN',
      businessName: 'Ada Provisions',
      dueDate: '2026-12-11',
      overdue: false,
      language: 'pcm',
      tone: 'gentle',
      items: '3 bags of rice',
    })
    expect(t).toContain('Mama Ngozi')
    expect(t).toContain('₦45,000')
    expect(t).toContain('3 bags of rice')
    expect(t).toContain('Friday 11 December')
    expect(t).toContain('- Ada Provisions')
  })
  it('writes a firm English reminder', () => {
    const t = buildReminder({
      customerName: 'Emeka',
      balanceMinor: 800_000,
      currency: 'NGN',
      language: 'en',
      tone: 'firm',
      overdue: true,
      dueDate: '2026-11-10',
      payNote: 'Transfer to my Opay 0803...',
    })
    expect(t).toMatch(/overdue/)
    expect(t).toContain('Transfer to my Opay')
  })
})
