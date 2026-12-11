/** A plain-text account statement the trader can share with a customer. */
import { formatMoney } from './money'
import type { Customer, Entry, Language } from './types'

export function buildStatement(opts: {
  customer: Customer
  entries: Entry[]
  currency: string
  businessName?: string
  payNote?: string
  language: Language
  now: Date
}): string {
  const { customer, currency, language } = opts
  const pcm = language === 'pcm'
  const list = opts.entries.filter((e) => e.customerId === customer.id && !e.deletedAt).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
  const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

  let balance = 0
  const lines: string[] = []
  lines.push(`${pcm ? 'Account for' : 'Statement for'} ${customer.name}`)
  if (opts.businessName?.trim()) lines.push(opts.businessName.trim())
  lines.push(`${pcm ? 'As of' : 'As at'} ${day(opts.now.toISOString())}`)
  lines.push('')
  for (const e of list) {
    balance += e.kind === 'credit' ? e.amountMinor : -e.amountMinor
    const what = e.kind === 'credit' ? (pcm ? 'Credit' : 'Credit') : pcm ? 'You pay' : 'Paid'
    const desc = e.description ? ` (${e.description})` : ''
    lines.push(`${day(e.occurredAt)}: ${what} ${formatMoney(e.amountMinor, currency)}${desc}`)
  }
  lines.push('')
  if (balance > 0) lines.push(`${pcm ? 'Wetin remain' : 'Balance owed'}: ${formatMoney(balance, currency)}`)
  else if (balance < 0) lines.push(`${pcm ? 'You don pay pass by' : 'Paid in advance'}: ${formatMoney(-balance, currency)}`)
  else lines.push(pcm ? 'E don clear. Thank you!' : 'Fully paid. Thank you!')
  if (balance > 0 && opts.payNote?.trim()) lines.push(opts.payNote.trim())
  return lines.join('\n')
}
