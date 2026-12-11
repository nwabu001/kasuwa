import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { formatMoney } from '../lib/money'
import { longDate, relativeTime, shortDate } from '../lib/format'
import { trustFor } from '../lib/trust'
import { buildReminder, telLink, whatsappLink } from '../lib/reminders'
import { buildStatement } from '../lib/statement'
import { deleteCustomer, updateCustomer } from '../db/repo'
import { Icon } from '../components/Icon'
import { Avatar, ConfirmSheet, Notice, Sheet, TopBar, TrustBadge } from '../components/ui'
import { CustomerForm } from '../components/CustomerForm'
import { EntryEditor } from '../components/EntryEditor'
import type { Entry } from '../lib/types'

export function CustomerPage() {
  const { id = '' } = useParams()
  const { t, lang, profile, customerById, summaries, entries, now, toast } = useApp()
  const navigate = useNavigate()
  const customer = customerById.get(id)
  const summary = summaries.get(id)
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editEntry, setEditEntry] = useState<Entry | null>(null)
  const cur = profile.currency

  const history = useMemo(
    () => entries.filter((e) => e.customerId === id).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt)),
    [entries, id],
  )
  const grouped = useMemo(() => {
    const out: Array<{ day: string; items: Entry[] }> = []
    for (const e of history) {
      const day = longDate(e.occurredAt)
      const last = out[out.length - 1]
      if (last && last.day === day) last.items.push(e)
      else out.push({ day, items: [e] })
    }
    return out
  }, [history])

  if (!customer || !summary) {
    return (
      <>
        <TopBar title={t('customers.title')} back="/customers" />
        <div className="page">
          <div className="card empty">
            <p>{t('customer.notFound')}</p>
            <Link className="btn btn-primary" to="/customers">
              {t('customers.title')}
            </Link>
          </div>
        </div>
      </>
    )
  }

  const trust = trustFor(summary)
  const owes = summary.balanceMinor
  const oldestOpen = summary.openCredits[0]
  const reminderText = buildReminder({
    customerName: customer.name,
    balanceMinor: owes,
    currency: cur,
    businessName: profile.businessName,
    dueDate: oldestOpen?.dueDate ?? null,
    overdue: summary.overdueMinor > 0,
    items: summary.openCredits.length === 1 ? oldestOpen?.description : null,
    payNote: profile.payNote,
    language: lang,
    tone: summary.maxDaysOverdue > 7 ? 'firm' : 'gentle',
  })
  const tel = telLink(customer.phone)

  const shareStatement = async () => {
    const text = buildStatement({ customer, entries, currency: cur, businessName: profile.businessName, payNote: profile.payNote, language: lang, now })
    try {
      if (navigator.share) {
        await navigator.share({ title: `${customer.name}`, text })
        return
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
    try {
      await navigator.clipboard.writeText(text)
      toast(t('remind.copied'))
    } catch {
      toast(t('common.error', { msg: 'clipboard' }))
    }
  }

  const trustColor =
    trust.level === 'reliable'
      ? 'var(--green-600)'
      : trust.level === 'fair'
        ? 'var(--gold-500)'
        : trust.level === 'watch'
          ? 'var(--clay-600)'
          : 'var(--ink-300)'

  return (
    <>
      <TopBar title={customer.name} back="/customers">
        <button type="button" className="icon-btn" aria-label={t('customer.edit')} onClick={() => setEditing(true)}>
          <Icon name="edit" />
        </button>
      </TopBar>
      <div className="page">
        <section className="profile-head">
          <Avatar id={customer.id} name={customer.name} large />
          <TrustBadge trust={trust} />
          <p className="balance-label">{owes > 0 ? t('customer.owes') : owes < 0 ? t('customer.credit') : t('customer.settled')}</p>
          <p className={`balance-big ${summary.overdueMinor > 0 ? 'amount-late' : owes <= 0 ? 'amount-paid' : ''}`}>{formatMoney(Math.abs(owes), cur)}</p>
          {summary.overdueMinor > 0 ? (
            <span className="badge late">
              {formatMoney(summary.overdueMinor, cur)} ·{' '}
              {summary.maxDaysOverdue === 1 ? t('customer.overdueBy1') : t('customer.overdueBy', { days: summary.maxDaysOverdue })}
            </span>
          ) : summary.nextDueDate && owes > 0 ? (
            <span className="small muted">{t('customer.dueOn', { date: shortDate(summary.nextDueDate) })}</span>
          ) : null}
          {summary.lastPaymentAt && <span className="small muted">{t('customer.lastPayment', { when: relativeTime(summary.lastPaymentAt, now, t) })}</span>}
        </section>

        <div className="row-actions">
          <Link className="btn btn-gold" to={`/add?customer=${customer.id}&kind=credit`}>
            <Icon name="arrowUp" size={18} /> {t('customer.newCredit')}
          </Link>
          <Link className="btn btn-primary" to={`/add?customer=${customer.id}&kind=payment`}>
            <Icon name="arrowDown" size={18} /> {t('customer.recordPayment')}
          </Link>
        </div>

        <div className="quick-actions">
          {tel ? (
            <a href={tel}>
              <Icon name="phone" />
              {t('customer.call')}
            </a>
          ) : (
            <button type="button" onClick={() => setEditing(true)}>
              <Icon name="phone" />
              {t('customer.phone')}
            </button>
          )}
          <a
            className="wa"
            href={whatsappLink(customer.phone, reminderText)}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={owes <= 0}
            onClick={(e) => {
              if (owes <= 0) {
                e.preventDefault()
                return
              }
              void updateCustomer(customer.id, { lastRemindedAt: new Date().toISOString() })
            }}
          >
            <Icon name="whatsapp" />
            WhatsApp
          </a>
          <Link to={`/remind?customer=${customer.id}`}>
            <Icon name="bell" />
            {t('customer.remind')}
          </Link>
          <button type="button" onClick={() => void shareStatement()}>
            <Icon name="share" />
            {t('customer.statement')}
          </button>
        </div>

        <section className="card card-pad trust-card" aria-labelledby="trust-title">
          <div className="spread">
            <h2 className="section-title" id="trust-title" style={{ margin: 0 }}>
              {t(`trust.${trust.level}`)}
            </h2>
            {trust.score != null && <b>{trust.score}/100</b>}
          </div>
          {trust.score != null && (
            <div className="meter" aria-hidden="true">
              <span style={{ width: `${trust.score}%`, background: trustColor }} />
            </div>
          )}
          <p className="small muted">
            {trust.creditsCounted >= 2
              ? t('trust.explain', { n: trust.creditsCounted, onTime: trust.onTimeCount, late: trust.lateCount })
              : t('trust.newExplain')}
          </p>
          {trust.suggestedLimitMinor != null && <p className="small">{t('trust.limit', { amount: formatMoney(trust.suggestedLimitMinor, cur) })}</p>}
          {customer.creditLimitMinor ? (
            <p className="small">
              {t('customer.limit')}: <b>{formatMoney(customer.creditLimitMinor, cur)}</b>
            </p>
          ) : null}
          {customer.creditLimitMinor && owes > customer.creditLimitMinor ? (
            <Notice tone="danger">{t('capture.overLimit', { name: customer.name, limit: formatMoney(customer.creditLimitMinor, cur) })}</Notice>
          ) : null}
        </section>

        {summary.openCredits.length > 0 && (
          <section aria-labelledby="open-title">
            <h2 className="section-title" id="open-title">
              {t('customer.open')}
            </h2>
            <ul className="card list" style={{ marginTop: 14 }}>
              {summary.openCredits.map((c) => (
                <li key={c.entryId} className="list-item" style={{ cursor: 'default' }}>
                  <span className="entry-icon credit">
                    <Icon name="calendar" size={18} />
                  </span>
                  <div className="list-main">
                    <div className="list-title">{c.description || t('capture.credit')}</div>
                    <div className="list-sub">
                      {c.daysOverdue > 0
                        ? c.daysOverdue === 1
                          ? t('customer.overdueBy1')
                          : t('customer.overdueBy', { days: c.daysOverdue })
                        : t('customer.dueOn', { date: shortDate(c.dueDate) })}
                    </div>
                  </div>
                  <div className={`list-amount ${c.daysOverdue > 0 ? 'amount-late' : ''}`}>{formatMoney(c.outstandingMinor, cur)}</div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="history-title">
          <h2 className="section-title" id="history-title">
            {t('customer.history')}
            <span className="small muted" style={{ fontWeight: 600 }}>
              {t('customer.totalCredit')} {formatMoney(summary.totalCreditMinor, cur)} · {t('customer.totalPaid')} {formatMoney(summary.totalPaidMinor, cur)}
            </span>
          </h2>
          {history.length === 0 ? (
            <p className="card card-pad muted" style={{ marginTop: 14 }}>
              {t('customer.noHistory')}
            </p>
          ) : (
            <div className="card" style={{ marginTop: 14 }}>
              {grouped.map((g) => (
                <div key={g.day}>
                  <div className="timeline-day">{g.day}</div>
                  <ul className="list">
                    {g.items.map((e) => (
                      <li key={e.id}>
                        <button
                          type="button"
                          className="list-item"
                          onClick={() => setEditEntry(e)}
                          aria-label={`${t('customer.editEntry')}: ${e.kind === 'credit' ? t('capture.credit') : t('capture.payment')} ${formatMoney(e.amountMinor, cur)}`}
                        >
                          <span className={`entry-icon ${e.kind}`}>
                            <Icon name={e.kind === 'credit' ? 'arrowUp' : 'arrowDown'} size={18} />
                          </span>
                          <div className="list-main">
                            <div className="list-title">{e.kind === 'credit' ? e.description || t('capture.credit') : t('capture.payment')}</div>
                            <div className="list-sub">
                              {new Date(e.occurredAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                              {e.source === 'voice' ? ' · 🎙' : ''}
                              {e.kind === 'credit' && e.dueDate ? ` · ${t('customer.dueOn', { date: shortDate(e.dueDate) })}` : ''}
                            </div>
                          </div>
                          <div className={`list-amount ${e.kind === 'payment' ? 'amount-paid' : ''}`}>
                            {e.kind === 'payment' ? '−' : '+'}
                            {formatMoney(e.amountMinor, cur)}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        <p className="center small muted">{t('customer.since', { date: longDate(customer.createdAt) })}</p>
        {customer.note && <p className="center small muted">{customer.note}</p>}
      </div>

      {editing && (
        <Sheet title={t('customer.edit')} onClose={() => setEditing(false)}>
          <CustomerForm
            initial={customer}
            suggestedLimitMinor={trust.suggestedLimitMinor}
            onCancel={() => setEditing(false)}
            onSubmit={async (v) => {
              await updateCustomer(customer.id, v)
              setEditing(false)
            }}
          />
          <button type="button" className="btn btn-danger btn-block" style={{ marginTop: 16 }} onClick={() => setConfirmDelete(true)}>
            <Icon name="trash" size={18} /> {t('customer.delete')}
          </button>
        </Sheet>
      )}
      {confirmDelete && (
        <ConfirmSheet
          title={t('customer.delete')}
          body={t('customer.deleteConfirm', { name: customer.name })}
          confirmLabel={t('common.delete')}
          danger
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            await deleteCustomer(customer.id)
            setEditing(false)
            navigate('/customers', { replace: true })
          }}
        />
      )}
      {editEntry && <EntryEditor entry={editEntry} onClose={() => setEditEntry(null)} />}
    </>
  )
}
