import type { StringKey } from '../i18n/strings'
import { daysBetween, parseISODate } from './dates'

type T = (key: StringKey, vars?: Record<string, string | number>) => string

export function relativeTime(iso: string | null | undefined, now: Date, t: T): string {
  if (!iso) return ''
  const then = new Date(iso)
  const mins = Math.round((now.getTime() - then.getTime()) / 60_000)
  if (mins < 1) return t('common.justNow')
  if (mins < 60) return t('common.minutesAgo', { n: mins })
  const days = daysBetween(then, now)
  if (days === 0) return t('common.hoursAgo', { n: Math.max(1, Math.round(mins / 60)) })
  if (days === 1) return t('common.yesterday')
  if (days < 30) return t('common.daysAgo', { n: days })
  return shortDate(iso)
}

/** "Fri 11 Dec" */
export function shortDate(isoOrDate: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate) ? parseISODate(isoOrDate) : new Date(isoOrDate)
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

/** "11 December 2026" */
export function longDate(iso: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? parseISODate(iso) : new Date(iso)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function timeOfDay(now: Date): 'morning' | 'afternoon' | 'evening' {
  const h = now.getHours()
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

/** A stable warm colour for a customer's avatar. */
export function avatarHue(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  const hues = [18, 32, 145, 160, 200, 260, 330, 48]
  return hues[h % hues.length]
}
