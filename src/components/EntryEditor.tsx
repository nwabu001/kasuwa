import { useState } from 'react'
import { useApp } from '../state/AppContext'
import { formatMoney, parseAmountInput } from '../lib/money'
import { toISODate } from '../lib/dates'
import { deleteEntry, restoreEntry, updateEntry } from '../db/repo'
import { Icon } from './Icon'
import { Sheet } from './ui'
import type { Entry, EntryKind } from '../lib/types'

/** Edit or delete one ledger entry. */
export function EntryEditor({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { t, profile, toast } = useApp()
  const [kind, setKind] = useState<EntryKind>(entry.kind)
  const [amount, setAmount] = useState(String(entry.amountMinor / 100))
  const [goods, setGoods] = useState(entry.description ?? '')
  const [due, setDue] = useState(entry.dueDate ?? '')
  const [date, setDate] = useState(toISODate(new Date(entry.occurredAt)))
  const amountMinor = parseAmountInput(amount)

  const save = async () => {
    if (!amountMinor) return
    const original = new Date(entry.occurredAt)
    let occurredAt = entry.occurredAt
    if (date && date !== toISODate(original)) {
      const [y, m, d] = date.split('-').map(Number)
      occurredAt = new Date(y, m - 1, d, original.getHours(), original.getMinutes()).toISOString()
    }
    try {
      await updateEntry(entry.id, { kind, amountMinor, description: goods, dueDate: kind === 'credit' ? due || null : null, occurredAt })
      onClose()
    } catch (e) {
      toast(t('common.error', { msg: e instanceof Error ? e.message : String(e) }))
    }
  }

  return (
    <Sheet title={t('customer.editEntry')} onClose={onClose}>
      <form
        className="form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="segmented" role="group" aria-label={t('capture.kind')}>
          <button type="button" className="credit" aria-pressed={kind === 'credit'} onClick={() => setKind('credit')}>
            {t('capture.credit')}
          </button>
          <button type="button" className="payment" aria-pressed={kind === 'payment'} onClick={() => setKind('payment')}>
            {t('capture.payment')}
          </button>
        </div>
        <div className="field">
          <label htmlFor="ee-amount">
            {t('capture.amount')} ({profile.currency})
          </label>
          <input
            id="ee-amount"
            className="input amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-invalid={!amountMinor}
          />
          <span className="hint">{amountMinor ? formatMoney(amountMinor, profile.currency) : ' '}</span>
        </div>
        <div className="field">
          <label htmlFor="ee-goods">{t('capture.goods')}</label>
          <input id="ee-goods" className="input" value={goods} onChange={(e) => setGoods(e.target.value)} maxLength={200} />
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="ee-date">{t('common.date')}</label>
            <input id="ee-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          {kind === 'credit' && (
            <div className="field">
              <label htmlFor="ee-due">{t('capture.due')}</label>
              <input id="ee-due" className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </div>
          )}
        </div>
        {entry.rawText && <p className="small muted">“{entry.rawText}”</p>}
        <div className="row-actions">
          <button
            type="button"
            className="btn btn-danger"
            onClick={async () => {
              await deleteEntry(entry.id)
              onClose()
              toast(t('customer.entryDeleted'), { label: t('capture.undo'), onAction: () => void restoreEntry(entry.id) })
            }}
          >
            <Icon name="trash" size={18} /> {t('customer.deleteEntry')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={!amountMinor}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Sheet>
  )
}
