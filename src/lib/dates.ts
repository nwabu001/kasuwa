/**
 * Due dates the way traders say them:
 * "Friday", "next week", "month end", "tomorrow", "next tomorrow" (the day after
 * tomorrow, as many Nigerians say it), "in 2 weeks", "after 5 days", "on the 15th".
 * All dates are local calendar days, written yyyy-mm-dd.
 */
import { wordsToNumber } from './numbers'

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const WEEKDAY_SHORT: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  tues: 2,
  wed: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  fri: 5,
  sat: 6,
}

export function toISODate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  r.setDate(r.getDate() + n)
  return r
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Whole days from a to b (b - a), by calendar day. */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000)
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function lastDayOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0)
}

function countWord(raw: string): number | null {
  if (/^\d+$/.test(raw)) return Number(raw)
  if (raw === 'a' || raw === 'one') return 1
  return wordsToNumber([raw])
}

export function parseDueDate(lower: string, now: Date): string | null {
  const today = startOfDay(now)

  if (/\bnext\s+tom+or+ow\b|\bnext\s+tmr\b|\bday\s+after\s+tom+or+ow\b/.test(lower)) return toISODate(addDays(today, 2))
  if (/\b(?:tom+or+ow|tomoro|tumoro|tumorrow|tmrw|tmr|tomorow)\b/.test(lower)) return toISODate(addDays(today, 1))
  if (/\b(?:today|tonight|this\s+evening|later\s+today|before\s+close)\b/.test(lower)) return toISODate(today)

  const rel =
    /\b(?:in|after|within|for)?\s*(\d+|a|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fourteen|twenty|thirty)\s+(day|days|week|weeks|month|months)(?:\s+time)?\b/.exec(
      lower,
    )
  if (rel) {
    const n = countWord(rel[1])
    if (n != null && n > 0 && n <= 365) {
      const unit = rel[2]
      if (unit.startsWith('day')) return toISODate(addDays(today, n))
      if (unit.startsWith('week')) return toISODate(addDays(today, n * 7))
      const r = new Date(today.getFullYear(), today.getMonth() + n, today.getDate())
      return toISODate(r)
    }
  }

  if (/\b(?:month[\s-]?end|end\s+of\s+(?:the\s+)?month|ending\s+of\s+(?:the\s+)?month|end\s+month|salary\s+day|when\s+salary\s+(?:come|enter))\b/.test(lower)) {
    let end = lastDayOfMonth(today)
    if (end.getTime() === today.getTime()) end = lastDayOfMonth(addDays(today, 1))
    return toISODate(end)
  }
  if (/\bnext\s+month\b/.test(lower)) {
    return toISODate(new Date(today.getFullYear(), today.getMonth() + 1, today.getDate()))
  }
  if (/\bnext\s+week\b/.test(lower)) return toISODate(addDays(today, 7))
  if (/\b(?:weekend|this\s+weekend)\b/.test(lower)) {
    const diff = (6 - today.getDay() + 7) % 7 || 7
    return toISODate(addDays(today, diff))
  }

  const wd = /\b(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)\b/.exec(lower)
  if (wd) {
    const name = wd[2]
    const target = WEEKDAYS.indexOf(name) >= 0 ? WEEKDAYS.indexOf(name) : WEEKDAY_SHORT[name]
    if (target != null && target >= 0) {
      let diff = (target - today.getDay() + 7) % 7
      if (diff === 0) diff = 7
      if (wd[1] && diff < 7) diff += 7
      return toISODate(addDays(today, diff))
    }
  }

  const dom = /\b(?:on|by|before)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/.exec(lower)
  if (dom) {
    const day = Number(dom[1])
    if (day >= 1 && day <= 31) {
      let d = new Date(today.getFullYear(), today.getMonth(), day)
      if (d.getMonth() !== today.getMonth() || d <= today) d = new Date(today.getFullYear(), today.getMonth() + 1, day)
      return toISODate(d)
    }
  }
  return null
}
