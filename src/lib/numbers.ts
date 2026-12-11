/**
 * Turns the ways traders say money into numbers:
 * "45k", "45,000", "₦45000", "1.5m", "45 thousand", "forty five thousand", "20 grand".
 * Everything here is pure and runs offline.
 */

const UNITS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
}
const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fourty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
}
const SCALES: Record<string, number> = {
  hundred: 100,
  thousand: 1_000,
  k: 1_000,
  grand: 1_000,
  million: 1_000_000,
  m: 1_000_000,
  billion: 1_000_000_000,
}

export const NUMBER_WORDS = new Set([...Object.keys(UNITS), ...Object.keys(TENS), 'hundred', 'thousand', 'million', 'billion', 'a', 'and', 'half'])

/** Parses a run of English number words such as "forty five thousand five hundred". */
export function wordsToNumber(words: string[]): number | null {
  let total = 0
  let current = 0
  let seen = false
  for (const raw of words) {
    const w = raw.toLowerCase()
    if (w === 'and') continue
    if (w === 'a') {
      current = current || 1
      continue
    }
    if (w in UNITS) {
      current += UNITS[w]
      seen = true
    } else if (w in TENS) {
      current += TENS[w]
      seen = true
    } else if (w === 'half') {
      // "one and half thousand" / "half million"
      current = (current || 0) + 0.5
      seen = true
    } else if (w === 'hundred') {
      current = (current || 1) * 100
      seen = true
    } else if (w === 'thousand' || w === 'million' || w === 'billion') {
      total += (current || 1) * SCALES[w]
      current = 0
      seen = true
    } else {
      return null
    }
  }
  return seen ? total + current : null
}

/** Reads a numeric token such as "45,000", "1.5", "45k", "1.5m", "2.5M". */
export function parseNumericToken(token: string): number | null {
  const m = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?([kKmM])?$/.exec(token.trim())
  if (!m) return null
  const whole = Number(m[1].replace(/,/g, ''))
  const frac = m[2] ? Number(`0.${m[2]}`) : 0
  let value = whole + frac
  if (m[3]) value *= m[3].toLowerCase() === 'k' ? 1_000 : 1_000_000
  return value
}

/** Major units (naira) to minor units (kobo), rounded to the nearest kobo. */
export function toMinor(major: number): number {
  return Math.round(major * 100)
}

export function fromMinor(minor: number): number {
  return minor / 100
}
