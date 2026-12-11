/** Money formatting. Amounts are kept as whole minor units (kobo, pesewas, cents). */

export interface CurrencyInfo {
  code: string
  symbol: string
  name: string
  locale: string
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'NGN', symbol: '₦', name: 'Nigerian naira', locale: 'en-NG' },
  { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian cedi', locale: 'en-GH' },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan shilling', locale: 'en-KE' },
  { code: 'XOF', symbol: 'CFA', name: 'West African CFA franc', locale: 'fr-SN' },
  { code: 'ZAR', symbol: 'R', name: 'South African rand', locale: 'en-ZA' },
  { code: 'UGX', symbol: 'USh', name: 'Ugandan shilling', locale: 'en-UG' },
  { code: 'TZS', symbol: 'TSh', name: 'Tanzanian shilling', locale: 'en-TZ' },
  { code: 'USD', symbol: '$', name: 'US dollar', locale: 'en-US' },
]

export function currencyInfo(code: string): CurrencyInfo {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0]
}

/** "₦45,000" (or "₦45,250.50" when there are kobo). */
export function formatMoney(minor: number, currency = 'NGN'): string {
  const info = currencyInfo(currency)
  const major = minor / 100
  const hasFraction = Math.abs(minor) % 100 !== 0
  const n = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(Math.abs(major))
  return `${minor < 0 ? '-' : ''}${info.symbol}${n}`
}

/** "₦45k", "₦1.2m": for tight spaces such as chart labels. */
export function formatMoneyShort(minor: number, currency = 'NGN'): string {
  const info = currencyInfo(currency)
  const major = Math.abs(minor / 100)
  const sign = minor < 0 ? '-' : ''
  const trim = (x: number) => (Math.round(x * 10) / 10).toString()
  if (major >= 1_000_000_000) return `${sign}${info.symbol}${trim(major / 1_000_000_000)}b`
  if (major >= 1_000_000) return `${sign}${info.symbol}${trim(major / 1_000_000)}m`
  if (major >= 10_000) return `${sign}${info.symbol}${trim(major / 1_000)}k`
  return formatMoney(minor, currency)
}

/** Reads what a trader types in an amount box: "45000", "45,000", "45k", "1.5m". */
export function parseAmountInput(raw: string): number | null {
  const s = raw.trim().replace(/[₦$\s]|ngn|naira/gi, '')
  if (!s) return null
  const m = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?([kKmM])?$/.exec(s)
  if (!m) return null
  let major = Number(m[1].replace(/,/g, '')) + (m[2] ? Number(`0.${m[2]}`) : 0)
  if (m[3]) major *= m[3].toLowerCase() === 'k' ? 1_000 : 1_000_000
  const minor = Math.round(major * 100)
  return minor > 0 ? minor : null
}
