/**
 * Payment reminders the trader sends from their own WhatsApp or SMS.
 * Kasuwa never messages anyone itself: it writes a polite note and opens the
 * trader's own app with it, so the customer hears from someone they know.
 */
import { formatMoney } from './money'
import type { Language } from './types'

export type ReminderTone = 'gentle' | 'firm'

export interface ReminderInput {
  customerName: string
  balanceMinor: number
  currency: string
  businessName?: string
  /** yyyy-mm-dd of the oldest unpaid sale's due date. */
  dueDate?: string | null
  overdue?: boolean
  items?: string | null
  payNote?: string | null
  language: Language
  tone: ReminderTone
}

function friendlyDate(iso: string, language: Language): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const s = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  return language === 'pcm' ? s : s
}

function firstName(name: string): string {
  return name.trim()
}

export function buildReminder(r: ReminderInput): string {
  const amount = formatMoney(r.balanceMinor, r.currency)
  const name = firstName(r.customerName)
  const from = r.businessName?.trim()
  const due = r.dueDate ? friendlyDate(r.dueDate, r.language) : null
  const lines: string[] = []

  if (r.language === 'pcm') {
    lines.push(`Good day ${name}, how you dey?`)
    if (r.tone === 'gentle') {
      lines.push(`Na small reminder say ${amount} still remain for your account${r.items ? ` (${r.items})` : ''}.`)
      if (due) lines.push(r.overdue ? `E suppose don land since ${due}.` : `We agree say you go pay by ${due}.`)
      lines.push('Anytime wey e good for you, abeg help me settle am. Thank you well well!')
    } else {
      lines.push(`Abeg, ${amount} wey you owe never still land${r.items ? ` (${r.items})` : ''}.`)
      if (due) lines.push(r.overdue ? `E don pass the date wey we agree (${due}).` : `Make e land before ${due}.`)
      lines.push('Abeg settle am this week so we fit continue to do business well. Thank you.')
    }
  } else {
    lines.push(`Hello ${name}, I hope you are well.`)
    if (r.tone === 'gentle') {
      lines.push(`This is a friendly reminder that ${amount} is still outstanding on your account${r.items ? ` (${r.items})` : ''}.`)
      if (due) lines.push(r.overdue ? `It was due on ${due}.` : `As agreed, it is due on ${due}.`)
      lines.push('Please pay whenever you can. Thank you for your custom!')
    } else {
      lines.push(`Your balance of ${amount} is now overdue${r.items ? ` (${r.items})` : ''}.`)
      if (due) lines.push(r.overdue ? `It was due on ${due}.` : `It is due on ${due}.`)
      lines.push('Please settle it this week so we can keep trading together. Thank you.')
    }
  }
  if (r.payNote?.trim()) lines.push(r.payNote.trim())
  if (from) lines.push(`- ${from}`)
  return lines.join('\n')
}

/**
 * Normalises a phone number to international digits for wa.me and sms: links.
 * Nigerian local numbers (0803...) become 234803...; other numbers keep their
 * country code when written with + or 00.
 */
export function normalisePhone(raw: string | null | undefined, defaultCountry = '234'): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  let digits = trimmed.replace(/[^\d]/g, '')
  if (!digits) return null
  if (trimmed.startsWith('+')) return digits.length >= 8 ? digits : null
  if (digits.startsWith('00')) digits = digits.slice(2)
  else if (digits.startsWith('0')) digits = defaultCountry + digits.slice(1)
  else if (digits.length <= 10) digits = defaultCountry + digits
  return digits.length >= 10 && digits.length <= 15 ? digits : null
}

export function whatsappLink(phone: string | null | undefined, text: string): string {
  const n = normalisePhone(phone)
  const q = `text=${encodeURIComponent(text)}`
  return n ? `https://wa.me/${n}?${q}` : `https://wa.me/?${q}`
}

export function smsLink(phone: string | null | undefined, text: string): string {
  const n = normalisePhone(phone)
  return `sms:${n ? `+${n}` : ''}?body=${encodeURIComponent(text)}`
}

export function telLink(phone: string | null | undefined): string | null {
  const n = normalisePhone(phone)
  return n ? `tel:+${n}` : null
}
