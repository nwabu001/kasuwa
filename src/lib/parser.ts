/**
 * Kasuwa's sentence parser.
 *
 * A trader says or types one sentence, in Nigerian Pidgin or English, such as
 *   "I give Mama Ngozi 3 bags of rice on credit, 45k, she go pay Friday"
 *   "Emeka don pay 10k"
 *   "Alhaji Musa collect 2 cartons indomie 9500 each, next week"
 * and this turns it into a ledger entry: who, credit or repayment, how much,
 * what was taken and when it is due.
 *
 * It is rule based on purpose: it runs on a cheap phone with no network,
 * returns in well under a millisecond and never sends a trader's book anywhere.
 * The app always shows the result for the trader to confirm or correct.
 */
import { NUMBER_WORDS, parseNumericToken, toMinor, wordsToNumber } from './numbers'
import { parseDueDate } from './dates'

export type EntryKind = 'credit' | 'payment'

export interface ParsedEntry {
  kind: EntryKind | null
  customerName: string | null
  /** True when the name matched a customer already in the book. */
  customerKnown: boolean
  /** Money in minor units (kobo for NGN). */
  amountMinor: number | null
  /** What was taken, such as "3 bags of rice". */
  items: string | null
  /** yyyy-mm-dd, only for credit sales. */
  dueDate: string | null
  /** 0 to 1: how sure the parser is that nothing is missing. */
  confidence: number
  missing: Array<'kind' | 'customer' | 'amount'>
}

export interface ParseOptions {
  now?: Date
  knownCustomers?: string[]
}

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

export const HONORIFICS = [
  'mama',
  'mummy',
  'mum',
  'mom',
  'papa',
  'daddy',
  'baba',
  'iya',
  'iyá',
  'mr',
  'mrs',
  'miss',
  'ms',
  'madam',
  'aunty',
  'auntie',
  'anty',
  'uncle',
  'bros',
  'brother',
  'bro',
  'sister',
  'sis',
  'oga',
  'madam',
  'alhaji',
  'alhaja',
  'hajia',
  'hajiya',
  'chief',
  'dr',
  'doctor',
  'pastor',
  'reverend',
  'rev',
  'mallam',
  'malam',
  'mazi',
  'nne',
  'nna',
  'ada',
  'iyalode',
  'prince',
  'princess',
  'engineer',
  'engr',
  'barr',
  'teacher',
  'aunt',
  'nana',
  'auntie',
  'maame',
  'dada',
  'mai',
  'baba-',
  'iye',
  'yeye',
]

const UNIT_WORDS = [
  'bag',
  'bags',
  'crate',
  'crates',
  'carton',
  'cartons',
  'tin',
  'tins',
  'pack',
  'packs',
  'packet',
  'packets',
  'piece',
  'pieces',
  'pcs',
  'kg',
  'kilo',
  'kilos',
  'kilogram',
  'kilograms',
  'litre',
  'litres',
  'liter',
  'liters',
  'derica',
  'dericas',
  'paint',
  'paints',
  'mudu',
  'congo',
  'congos',
  'basket',
  'baskets',
  'tuber',
  'tubers',
  'yard',
  'yards',
  'bottle',
  'bottles',
  'sachet',
  'sachets',
  'roll',
  'rolls',
  'dozen',
  'dozens',
  'bundle',
  'bundles',
  'gallon',
  'gallons',
  'jerrycan',
  'jerrycans',
  'keg',
  'kegs',
  'bale',
  'bales',
  'sack',
  'sacks',
  'cup',
  'cups',
  'plate',
  'plates',
  'wrap',
  'wraps',
  'loaf',
  'loaves',
  'box',
  'boxes',
  'pair',
  'pairs',
  'bunch',
  'bunches',
  'heap',
  'heaps',
  'tray',
  'trays',
  'set',
  'sets',
  'unit',
  'units',
  'mudus',
  'bowl',
  'bowls',
  'drum',
  'drums',
  'pot',
  'pots',
  'portion',
  'portions',
  'tonne',
  'tonnes',
  'ton',
  'tons',
]
const UNIT_SET = new Set(UNIT_WORDS)

const STOP_WORDS = new Set([
  'i',
  'me',
  'my',
  'mine',
  'we',
  'us',
  'our',
  'you',
  'your',
  'he',
  'him',
  'his',
  'she',
  'her',
  'they',
  'them',
  'their',
  'dem',
  'una',
  'am',
  'e',
  'im',
  'wey',
  'don',
  'dey',
  'go',
  'come',
  'na',
  'no',
  'not',
  'say',
  'make',
  'the',
  'a',
  'an',
  'of',
  'on',
  'in',
  'at',
  'to',
  'for',
  'from',
  'with',
  'and',
  'or',
  'but',
  'so',
  'then',
  'credit',
  'owe',
  'owes',
  'owing',
  'pay',
  'pays',
  'paid',
  'paying',
  'later',
  'today',
  'tomorrow',
  'yesterday',
  'next',
  'week',
  'weeks',
  'month',
  'months',
  'day',
  'days',
  'end',
  'give',
  'gave',
  'given',
  'giving',
  'sell',
  'sold',
  'selling',
  'take',
  'took',
  'taken',
  'carry',
  'carried',
  'collect',
  'collected',
  'bring',
  'brought',
  'send',
  'sent',
  'buy',
  'bought',
  'naira',
  'k',
  'each',
  'balance',
  'money',
  'cash',
  'transfer',
  'transferred',
  'part',
  'payment',
  'some',
  'all',
  'remaining',
  'rest',
  'just',
  'now',
  'has',
  'have',
  'had',
  'will',
  'would',
  'should',
  'is',
  'was',
  'be',
  'been',
  'already',
  'also',
  'again',
  'small',
  'plenty',
  'settle',
  'settled',
  'clear',
  'cleared',
  'remit',
  'deposit',
  'deposited',
  'drop',
  'dropped',
  'receive',
  'received',
  'by',
  'before',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
  'weekend',
  'this',
  'that',
  'these',
  'those',
  'it',
  'its',
  'one',
  'only',
  'per',
  'apiece',
  'goods',
  'market',
  'shop',
  'customer',
  'bashi',
  'gbese',
  'ugwo',
  'ụgwọ',
  'promise',
  'promised',
  'until',
  'till',
  'within',
  'after',
  'time',
  'returned',
  'return',
  'abeg',
  'oh',
  'o',
  'sha',
  'jare',
  'abi',
  'sef',
  'ehn',
  'ok',
  'okay',
  'yes',
  'please',
  'tonight',
  'evening',
  'morning',
  'thousand',
  'million',
  'hundred',
  'grand',
  'ngn',
  'bucks',
  'transport',
])

const TITLE_CASE_KEEP = new Set(['of', 'de', 'da', 'van', 'von'])

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normalise(text: string): string {
  return text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim()
}

function titleCase(s: string): string {
  return s
    .split(' ')
    .filter(Boolean)
    .map((w, i) => {
      const lw = w.toLowerCase()
      if (i > 0 && TITLE_CASE_KEEP.has(lw)) return lw
      return lw
        .split('-')
        .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : p))
        .join('-')
    })
    .join(' ')
}

function isNameWord(w: string): boolean {
  const lw = w.toLowerCase().replace(/[.,!?;:'"]+$/g, '')
  if (!lw || (lw.length < 2 && !/^[a-z]$/i.test(lw))) return false
  if (STOP_WORDS.has(lw) || UNIT_SET.has(lw) || NUMBER_WORDS.has(lw)) return false
  if (/\d/.test(lw)) return false
  return /^[\p{L}][\p{L}'-]*$/u.test(lw)
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]
    dp[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return dp[b.length]
}

function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\d][\p{L}\d'.,-]*/gu) ?? []
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

interface MoneyCandidate {
  value: number
  start: number
  end: number
  strength: number
  each: boolean
}

const EACH_AFTER =
  /^\s*(?:each|per\s+(?:one|bag|crate|carton|piece|unit|kg|tin|pack|bottle|\w+)|apiece|one[\s-]one|for\s+one|a\s+(?:bag|crate|carton|piece|unit))\b/i

function findMoney(text: string): MoneyCandidate[] {
  const out: MoneyCandidate[] = []
  const taken: Array<[number, number]> = []
  const overlaps = (s: number, e: number) => taken.some(([a, b]) => s < b && e > a)
  const push = (value: number, start: number, end: number, strength: number) => {
    if (!Number.isFinite(value) || value <= 0 || overlaps(start, end)) return
    taken.push([start, end])
    const each = EACH_AFTER.test(text.slice(end))
    out.push({ value, start, end, strength, each })
  }

  // 1. Currency sign or word before the number: ₦45,000  N45k  NGN 45000  naira 5000
  for (const m of text.matchAll(/(?:₦|\bngn\s?|\bn(?=\d)|\bnaira\s)(\d[\d,]*(?:\.\d+)?)(\s?(?:k|m|thousand|million)\b)?/gi)) {
    const base = parseNumericToken(m[1])
    if (base == null) continue
    const suffix = (m[2] ?? '').trim().toLowerCase()
    const mult = suffix === 'k' || suffix === 'thousand' ? 1_000 : suffix === 'm' || suffix === 'million' ? 1_000_000 : 1
    push(base * mult, m.index!, m.index! + m[0].length, 3)
  }

  // 2. A number with a money suffix: 45k, 1.5m, 45 thousand, 20 grand, 5000 naira
  for (const m of text.matchAll(/\b(\d[\d,]*(?:\.\d+)?)\s?(k|m|thousand|million|grand|naira|ngn|bucks)\b(?:\s?naira\b)?/gi)) {
    const base = parseNumericToken(m[1])
    if (base == null) continue
    const s = m[2].toLowerCase()
    // "2 m" right before a unit-like word is a length, not money; rare in a market but skip it.
    const mult = s === 'k' || s === 'thousand' || s === 'grand' ? 1_000 : s === 'm' || s === 'million' ? 1_000_000 : 1
    push(base * mult, m.index!, m.index! + m[0].length, 3)
  }

  // 3. Number words: "forty five thousand", "five hundred naira", "two million"
  const wordRun =
    /\b((?:(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fourty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|half|and|a)\b\s?)+)(naira)?/gi
  for (const m of text.matchAll(wordRun)) {
    const ws = m[1].trim().split(/\s+/)
    // trim leading/trailing glue words
    while (ws.length && /^(and|a)$/i.test(ws[0])) ws.shift()
    while (ws.length && /^(and|a)$/i.test(ws[ws.length - 1])) ws.pop()
    if (!ws.length) continue
    const hasScale = ws.some((w) => /^(hundred|thousand|million|billion)$/i.test(w))
    if (!hasScale && !m[2]) continue // "three bags" is a quantity
    const value = wordsToNumber(ws)
    if (value == null) continue
    push(value, m.index!, m.index! + m[0].length, m[2] ? 3 : 2)
  }

  // 4. Bare numbers: 45000, 45,000. Small numbers before a unit word are quantities.
  for (const m of text.matchAll(/\b(\d[\d,]*(?:\.\d+)?)\b/g)) {
    const value = parseNumericToken(m[1])
    if (value == null) continue
    const after = text
      .slice(m.index! + m[0].length)
      .trimStart()
      .toLowerCase()
    const nextWord = after.split(/[\s,.;]+/)[0] ?? ''
    if (UNIT_SET.has(nextWord)) continue
    if (/^(days?|weeks?|months?|years?|times?|st|nd|rd|th|pm|am|o'?clock)$/.test(nextWord)) continue
    // a date such as 20/12 or a phone number is not money
    if (/^[/:-]\d/.test(after)) continue
    if (m[1].replace(/,/g, '').length >= 9 && !m[1].includes(',')) continue
    if (value < 50) continue
    push(value, m.index!, m.index! + m[0].length, 1)
  }

  return out
}

// ---------------------------------------------------------------------------
// Quantities and items
// ---------------------------------------------------------------------------

interface ItemMatch {
  quantity: number
  text: string
  start: number
  end: number
}

const QTY = '(\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|half|a|an)'

function findItems(text: string): ItemMatch[] {
  const out: ItemMatch[] = []
  const re = new RegExp(`\\b${QTY}\\s+(${UNIT_WORDS.join('|')})\\b(?:\\s+of)?((?:\\s+[\\p{L}'-]+){0,2})`, 'giu')
  for (const m of text.matchAll(re)) {
    const qRaw = m[1].toLowerCase()
    const quantity = /^\d/.test(qRaw) ? Number(qRaw) : qRaw === 'half' ? 0.5 : qRaw === 'a' || qRaw === 'an' ? 1 : (wordsToNumber([qRaw]) ?? 1)
    const tail: string[] = []
    for (const w of (m[3] ?? '').trim().split(/\s+/).filter(Boolean)) {
      const lw = w.toLowerCase()
      if (STOP_WORDS.has(lw) || /\d/.test(lw)) break
      tail.push(lw)
    }
    const unit = m[2].toLowerCase()
    const label = [qRaw === 'a' || qRaw === 'an' ? '1' : m[1].toLowerCase(), unit, ...(tail.length ? ['of', ...tail] : [])].join(' ')
    const consumed = m[0].trimEnd().length - ((m[3] ?? '').trim().length ? (m[3] ?? '').trim().length - tail.join(' ').length : 0)
    out.push({ quantity, text: label, start: m.index!, end: m.index! + Math.max(consumed, m[1].length + 1 + unit.length) })
  }
  return out
}

// ---------------------------------------------------------------------------
// Credit or payment
// ---------------------------------------------------------------------------

const CREDIT_SIGNALS: Array<[RegExp, number]> = [
  [/\b(?:on|for|as|na|with)\s+credit\b/, 4],
  [/\bcredit\b/, 2],
  [/\b(?:go|will|go\s+come|wan|want\s+to|promise(?:d)?\s+to|say\s+(?:she|he|e|im)\s+go)\s+pay\b/, 4],
  [/\bpay\s+(?:later|tomorrow|next|on|by|for\s+am\s+later|small\s+small|at\s+month)\b/, 4],
  [/\b(?:owe|owes|owing|dey\s+owe|still\s+owe)\b/, 3],
  [/\b(?:bashi|gbese|ugwo|ụgwọ|loan|lend|lent|borrow(?:ed)?|trust)\b/, 3],
  [/\b(?:give|gave|giving|sell|sold|selling|supply|supplied)\s+(?!me\b|us\b)/, 2],
  [/\b(?:take|took|taken|collect(?:ed)?|carry|carried|buy|bought|pick(?:ed)?)\b/, 1.5],
  [/\b(?:book|write|wrote|put)\s+(?:am|it|her|him)?\s*(?:down|for|on)\b/, 2],
]

const PAYMENT_SIGNALS: Array<[RegExp, number]> = [
  [/\b(?:don|has|have|had|just|finally|don\s+come)\s+(?:pay|paid|settle|clear|send|bring|transfer)/, 5],
  [/\b(?:paid|repaid|settled|cleared|remitted|refunded)\b/, 4],
  [/\bpay(?:s)?\b(?!\s+(?:later|tomorrow|next|by|small\s+small|at\s+month))/, 2],
  [/\b(?:settle|clear|remit|repay)\b/, 2.5],
  [/\b(?:give|gave|send|sent|bring|brought|transfer(?:red)?|drop(?:ped)?|deposit(?:ed)?)\s+(?:me|us)\b/, 4],
  [/\b(?:brought|transferred|deposited|dropped|sent)\b/, 2],
  [/\bbring\b/, 2],
  [/\b(?:bring|send|transfer)\s+(?:\S+\s+){0,2}?come\b/, 2],
  [/\b(?:received|receive|collect(?:ed)?)\s+(?:\S+\s+){0,2}?from\b/, 4],
  [/\b(?:part[\s-]?payment|installment|instalment|balance|repayment|payment)\b/, 2],
]

function scoreKind(lower: string): { kind: EntryKind | null; margin: number } {
  let credit = 0
  let payment = 0
  for (const [re, w] of CREDIT_SIGNALS) if (re.test(lower)) credit += w
  for (const [re, w] of PAYMENT_SIGNALS) if (re.test(lower)) payment += w
  // A future "go pay" is a promise, so it weakens the plain "pay" signal.
  if (/\b(?:go|will|wan)\s+pay\b/.test(lower)) payment = Math.max(0, payment - 2)
  if (credit === 0 && payment === 0) return { kind: null, margin: 0 }
  if (credit === payment) return { kind: null, margin: 0 }
  return credit > payment ? { kind: 'credit', margin: credit - payment } : { kind: 'payment', margin: payment - credit }
}

// ---------------------------------------------------------------------------
// Customer name
// ---------------------------------------------------------------------------

function matchKnown(text: string, known: string[]): string | null {
  const lower = ` ${text
    .toLowerCase()
    .replace(/[^\p{L}\d' -]/gu, ' ')
    .replace(/\s+/g, ' ')} `
  let best: { name: string; score: number } | null = null
  const tokens = lower.trim().split(' ')
  for (const name of known) {
    const n = name.toLowerCase().trim()
    if (!n) continue
    if (lower.includes(` ${n} `)) {
      const score = 100 + n.length
      if (!best || score > best.score) best = { name, score }
      continue
    }
    // Distinctive part of the name: "Ngozi" finds "Mama Ngozi".
    const parts = n.split(' ').filter((p) => p.length >= 3 && !HONORIFICS.includes(p))
    for (const p of parts) {
      for (const t of tokens) {
        if (t.length < 3) continue
        const exact = t === p
        const close = !exact && p.length >= 5 && levenshtein(t, p) <= 1
        if (exact || close) {
          const score = (exact ? 50 : 30) + p.length
          if (!best || score > best.score) best = { name, score }
        }
      }
    }
  }
  return best?.name ?? null
}

const DAY_NAMES = new Set(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'])

function takeName(tokens: string[], from: number, max: number, afterHonorific = false): string[] {
  const out: string[] = []
  for (let i = from; i < tokens.length && out.length < max; i++) {
    const t = tokens[i].replace(/[.,!?;:"]+$/g, '')
    // "Oga Sunday", "Mama Friday": day names are common Nigerian first names.
    const dayName = afterHonorific && out.length === 0 && DAY_NAMES.has(t.toLowerCase())
    if (!dayName && !isNameWord(t)) break
    out.push(t)
    if (/[.,!?;:]$/.test(tokens[i])) break
  }
  return out
}

function findName(text: string, items: ItemMatch[]): string | null {
  // Blank out item phrases so "3 bags of Rice" never reads as a name.
  let masked = text
  for (const it of items) masked = masked.slice(0, it.start) + ' '.repeat(it.end - it.start) + masked.slice(it.end)
  const tokens = masked.split(/\s+/).filter(Boolean)
  const lowerTokens = tokens.map((t) => t.toLowerCase().replace(/[.,!?;:"]+$/g, ''))

  // 1. Honorific + name: "Mama Ngozi", "Alhaji Musa Bello", "Iya Bisi"
  for (let i = 0; i < tokens.length; i++) {
    if (HONORIFICS.includes(lowerTokens[i].replace(/\.$/, ''))) {
      const rest = takeName(tokens, i + 1, 2, true)
      if (rest.length) return titleCase([tokens[i].replace(/\.$/, ''), ...rest].join(' '))
    }
  }

  // 2. Verb or preposition before the name: "give Emeka", "sold to Bayo", "from Musa"
  const before = new Set([
    'give',
    'gave',
    'giving',
    'sell',
    'sold',
    'selling',
    'to',
    'from',
    'supply',
    'supplied',
    'credit',
    'credited',
    'lend',
    'lent',
    'trust',
    'for',
    'customer',
    'remind',
  ])
  for (let i = 0; i < tokens.length - 1; i++) {
    if (before.has(lowerTokens[i])) {
      const name = takeName(tokens, i + 1, 3)
      if (name.length) return titleCase(name.join(' '))
    }
  }

  // 3. Name before a verb: "Emeka paid", "Chinedu don pay", "Tunde owes"
  const after =
    /^(?:pay|pays|paid|don|has|have|owe|owes|dey|take|took|collect|collected|carry|carried|buy|bought|bring|brought|send|sent|transfer|transferred|settle|settled|give|gave|still|just|go|will|come|clear|cleared|wan)$/
  for (let i = 1; i < tokens.length; i++) {
    if (after.test(lowerTokens[i])) {
      const name: string[] = []
      for (let j = i - 1; j >= 0 && name.length < 3; j--) {
        const t = tokens[j].replace(/[.,!?;:"]+$/g, '')
        if (!isNameWord(t)) break
        name.unshift(t)
      }
      if (name.length) return titleCase(name.join(' '))
    }
  }

  // 4. Capitalised words anywhere (typed sentences): "Rice for Ifeoma" is caught above,
  //    this catches "Ifeoma 2 crates egg 9k".
  const caps = text.match(/\b[A-Z][\p{L}'-]+(?:\s+[A-Z][\p{L}'-]+){0,2}/gu) ?? []
  for (const c of caps) {
    const ws = c.split(/\s+/).filter((w) => isNameWord(w))
    if (ws.length && ws.length === c.split(/\s+/).length && !(ws.length === 1 && /^I$/.test(ws[0]))) {
      return titleCase(ws.join(' '))
    }
  }

  // 5. A lone first word that is not a known word: "emeka 5k"
  if (tokens.length && isNameWord(tokens[0]) && tokens.length <= 6) return titleCase(tokens[0])
  return null
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export function parseEntry(input: string, options: ParseOptions = {}): ParsedEntry {
  const now = options.now ?? new Date()
  const text = normalise(input)
  const lower = text.toLowerCase()

  const items = findItems(text)
  const money = findMoney(text)

  // Pick the strongest money mention; on a tie the later one wins
  // ("3 bags of rice ... 45000" puts the price after the goods).
  let amount: MoneyCandidate | null = null
  for (const m of money) {
    if (!amount || m.strength > amount.strength || (m.strength === amount.strength && m.start > amount.start)) amount = m
  }
  let amountMajor = amount?.value ?? null
  if (amount?.each && items.length) {
    const qty = items.reduce((s, it) => s + it.quantity, 0)
    amountMajor = amount.value * qty
  }

  const { kind, margin } = scoreKind(lower)

  let customerName: string | null = null
  let customerKnown = false
  if (options.knownCustomers?.length) {
    const known = matchKnown(text, options.knownCustomers)
    if (known) {
      customerName = known
      customerKnown = true
    }
  }
  if (!customerName) customerName = findName(text, items)

  // The name is taken out first so "Oga Sunday" is not read as a due date.
  let dateText = lower
  if (customerName) {
    for (const part of customerName.toLowerCase().split(' '))
      dateText = dateText.replace(new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`), ' ')
  }
  const dueDate = kind === 'payment' ? null : parseDueDate(dateText, now)

  const missing: ParsedEntry['missing'] = []
  if (!kind) missing.push('kind')
  if (!customerName) missing.push('customer')
  if (amountMajor == null) missing.push('amount')

  let confidence = 0
  if (kind) confidence += margin >= 3 ? 0.35 : 0.25
  if (customerName) confidence += customerKnown ? 0.35 : 0.28
  if (amountMajor != null) confidence += amount && amount.strength >= 2 ? 0.3 : 0.2

  return {
    kind,
    customerName,
    customerKnown,
    amountMinor: amountMajor == null ? null : toMinor(amountMajor),
    items: items.length ? items.map((i) => i.text).join(', ') : null,
    dueDate,
    confidence: Math.round(Math.min(1, confidence) * 100) / 100,
    missing,
  }
}

/** Exposed for tests. */
export const __test = { findMoney, findItems, findName, scoreKind, matchKnown, words }
