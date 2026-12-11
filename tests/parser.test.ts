import { describe, expect, it } from 'vitest'
import { parseEntry, __test } from '../src/lib/parser'
import { parseDueDate } from '../src/lib/dates'
import { parseNumericToken, wordsToNumber } from '../src/lib/numbers'

// Thursday 10 December 2026, local time
const NOW = new Date(2026, 11, 10, 10, 0, 0)
const p = (s: string, known: string[] = []) => parseEntry(s, { now: NOW, knownCustomers: known })

describe('numbers', () => {
  it('reads numeric tokens', () => {
    expect(parseNumericToken('45k')).toBe(45_000)
    expect(parseNumericToken('45,000')).toBe(45_000)
    expect(parseNumericToken('1.5m')).toBe(1_500_000)
    expect(parseNumericToken('2.5K')).toBe(2_500)
    expect(parseNumericToken('abc')).toBeNull()
  })
  it('reads number words', () => {
    expect(wordsToNumber('forty five thousand'.split(' '))).toBe(45_000)
    expect(wordsToNumber('two million five hundred thousand'.split(' '))).toBe(2_500_000)
    expect(wordsToNumber('five hundred'.split(' '))).toBe(500)
    expect(wordsToNumber('one hundred and twenty thousand'.split(' '))).toBe(120_000)
    expect(wordsToNumber(['rice'])).toBeNull()
  })
})

describe('parseEntry: credit sales', () => {
  it('reads the classic Pidgin credit sale', () => {
    const r = p('I give Mama Ngozi 3 bags of rice on credit, 45k')
    expect(r.kind).toBe('credit')
    expect(r.customerName).toBe('Mama Ngozi')
    expect(r.amountMinor).toBe(4_500_000)
    expect(r.items).toBe('3 bags of rice')
    expect(r.missing).toEqual([])
    expect(r.confidence).toBeGreaterThanOrEqual(0.8)
  })

  it('reads a promise to pay as credit with its due date', () => {
    const r = p('Alhaji Musa take 2 cartons of indomie, 18,500, e go pay Friday')
    expect(r.kind).toBe('credit')
    expect(r.customerName).toBe('Alhaji Musa')
    expect(r.amountMinor).toBe(1_850_000)
    expect(r.items).toBe('2 cartons of indomie')
    expect(r.dueDate).toBe('2026-12-11')
  })

  it('multiplies a price given "each"', () => {
    const r = p('Iya Bisi collect 4 crates of egg 3500 each, pay next week')
    expect(r.kind).toBe('credit')
    expect(r.customerName).toBe('Iya Bisi')
    expect(r.amountMinor).toBe(1_400_000)
    expect(r.dueDate).toBe('2026-12-17')
  })

  it('reads English with a currency sign', () => {
    const r = p('Sold 5 litres of palm oil to Chinedu for ₦12,500 on credit, due month end')
    expect(r.kind).toBe('credit')
    expect(r.customerName).toBe('Chinedu')
    expect(r.amountMinor).toBe(1_250_000)
    expect(r.items).toBe('5 litres of palm oil')
    expect(r.dueDate).toBe('2026-12-31')
  })

  it('reads lower-case speech with number words', () => {
    const r = p('mama tolu owe me forty five thousand naira for the cement')
    expect(r.kind).toBe('credit')
    expect(r.customerName).toBe('Mama Tolu')
    expect(r.amountMinor).toBe(4_500_000)
  })

  it('reads "dey owe" and the day after tomorrow', () => {
    const r = p('Oga Sunday dey owe 7k, e go pay next tomorrow')
    expect(r.kind).toBe('credit')
    expect(r.customerName).toBe('Oga Sunday')
    expect(r.amountMinor).toBe(700_000)
    expect(r.dueDate).toBe('2026-12-12')
  })

  it('understands local words for debt', () => {
    expect(p('Bashi for Malam Sani 15k').kind).toBe('credit')
    expect(p('Mama Ibeji gbese 6000').kind).toBe('credit')
  })

  it('reads millions', () => {
    const r = p('Chief Okafor take 20 bags of cement on credit 1.2m')
    expect(r.amountMinor).toBe(120_000_000)
    expect(r.customerName).toBe('Chief Okafor')
  })
})

describe('parseEntry: repayments', () => {
  it('reads "don pay"', () => {
    const r = p('Emeka don pay 10k')
    expect(r.kind).toBe('payment')
    expect(r.customerName).toBe('Emeka')
    expect(r.amountMinor).toBe(1_000_000)
    expect(r.dueDate).toBeNull()
  })

  it('reads a transfer', () => {
    const r = p('Aunty Kemi transfer 25,000 give me this morning')
    expect(r.kind).toBe('payment')
    expect(r.customerName).toBe('Aunty Kemi')
    expect(r.amountMinor).toBe(2_500_000)
  })

  it('reads English past tense', () => {
    const r = p('Tunde paid N5000 of his balance')
    expect(r.kind).toBe('payment')
    expect(r.customerName).toBe('Tunde')
    expect(r.amountMinor).toBe(500_000)
  })

  it('reads "received from"', () => {
    const r = p('Received 8k from Mrs Adebayo')
    expect(r.kind).toBe('payment')
    expect(r.customerName).toBe('Mrs Adebayo')
    expect(r.amountMinor).toBe(800_000)
  })

  it('reads "bring" money', () => {
    const r = p('Baba Femi bring 3k come today')
    expect(r.kind).toBe('payment')
    expect(r.amountMinor).toBe(300_000)
  })
})

describe('parseEntry: known customers', () => {
  const known = ['Mama Ngozi', 'Emeka Obi', 'Alhaji Musa Bello']
  it('matches the full name', () => {
    expect(p('Mama Ngozi don pay 5k', known)).toMatchObject({ customerName: 'Mama Ngozi', customerKnown: true })
  })
  it('matches a distinctive part of the name', () => {
    expect(p('ngozi pay 5k', known)).toMatchObject({ customerName: 'Mama Ngozi', customerKnown: true })
    expect(p('Emeka collect 2 bags rice 30k', known)).toMatchObject({ customerName: 'Emeka Obi', customerKnown: true })
  })
  it('forgives a one-letter speech slip', () => {
    expect(p('alhaji bellow take 9k on credit', known).customerName).toBe('Alhaji Musa Bello')
  })
})

describe('parseEntry: what is missing', () => {
  it('reports missing parts instead of guessing', () => {
    const r = p('3 bags of rice')
    expect(r.amountMinor).toBeNull()
    expect(r.missing).toContain('amount')
    expect(r.missing).toContain('kind')
  })
  it('does not take a quantity as money', () => {
    expect(p('Mama Ngozi take 3 bags rice').amountMinor).toBeNull()
  })
  it('does not take a phone number as money', () => {
    expect(p('Emeka 08031234567 owe 2k').amountMinor).toBe(200_000)
  })
  it('handles empty input', () => {
    const r = p('   ')
    expect(r).toMatchObject({ kind: null, customerName: null, amountMinor: null, confidence: 0 })
  })
})

describe('due dates', () => {
  const d = (s: string) => parseDueDate(s.toLowerCase(), NOW)
  it('reads relative days', () => {
    expect(d('tomorrow')).toBe('2026-12-11')
    expect(d('tmrw')).toBe('2026-12-11')
    expect(d('in 2 weeks')).toBe('2026-12-24')
    expect(d('after five days')).toBe('2026-12-15')
    expect(d('next month')).toBe('2027-01-10')
  })
  it('reads weekdays', () => {
    expect(d('friday')).toBe('2026-12-11')
    expect(d('thursday')).toBe('2026-12-17')
    expect(d('next monday')).toBe('2026-12-21')
    expect(d('weekend')).toBe('2026-12-12')
  })
  it('reads a day of the month', () => {
    expect(d('pay by the 15th')).toBe('2026-12-15')
    expect(d('on the 5th')).toBe('2027-01-05')
  })
  it('returns null when no date is given', () => {
    expect(d('just 5k')).toBeNull()
  })
})

describe('internals', () => {
  it('finds items with units', () => {
    expect(__test.findItems('2 crates of egg and 1 bag of beans').map((i) => i.text)).toEqual(['2 crates of egg', '1 bag of beans'])
  })
})
