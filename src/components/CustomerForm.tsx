import { useState } from 'react'
import { useApp } from '../state/AppContext'
import { formatMoney, parseAmountInput } from '../lib/money'
import type { Customer } from '../lib/types'

export interface CustomerFormValues {
  name: string
  phone: string | null
  note: string | null
  creditLimitMinor: number | null
}

export function CustomerForm({
  initial,
  suggestedLimitMinor,
  onSubmit,
  onCancel,
}: {
  initial?: Customer
  suggestedLimitMinor?: number | null
  onSubmit: (v: CustomerFormValues) => void | Promise<void>
  onCancel: () => void
}) {
  const { t, profile } = useApp()
  const [name, setName] = useState(initial?.name ?? '')
  const [phone, setPhone] = useState(initial?.phone ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [limit, setLimit] = useState(initial?.creditLimitMinor ? String(initial.creditLimitMinor / 100) : '')
  const [tried, setTried] = useState(false)
  const limitMinor = parseAmountInput(limit)
  const limitInvalid = limit.trim() !== '' && limitMinor == null

  return (
    <form
      className="form"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault()
        setTried(true)
        if (!name.trim() || limitInvalid) return
        await onSubmit({ name: name.trim(), phone: phone.trim() || null, note: note.trim() || null, creditLimitMinor: limitMinor })
      }}
    >
      <div className="field">
        <label htmlFor="cf-name">{t('customer.name')}</label>
        <input
          id="cf-name"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          autoComplete="off"
          aria-invalid={tried && !name.trim()}
          required
        />
      </div>
      <div className="field">
        <label htmlFor="cf-phone">{t('customer.phone')}</label>
        <input
          id="cf-phone"
          className="input"
          type="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="0803 000 0000"
          maxLength={24}
          autoComplete="off"
        />
      </div>
      <div className="field">
        <label htmlFor="cf-limit">
          {t('customer.limit')} ({profile.currency})
        </label>
        <input id="cf-limit" className="input" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} aria-invalid={limitInvalid} />
        {suggestedLimitMinor ? (
          <button type="button" className="btn btn-soft btn-sm" style={{ justifySelf: 'start' }} onClick={() => setLimit(String(suggestedLimitMinor / 100))}>
            {t('trust.limit', { amount: formatMoney(suggestedLimitMinor, profile.currency) })}
          </button>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="cf-note">{t('customer.note')}</label>
        <textarea id="cf-note" className="textarea" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} />
      </div>
      <div className="row-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          {t('customer.cancel')}
        </button>
        <button type="submit" className="btn btn-primary">
          {t('customer.save')}
        </button>
      </div>
    </form>
  )
}
