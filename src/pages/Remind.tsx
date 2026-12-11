import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { formatMoney } from '../lib/money'
import { relativeTime } from '../lib/format'
import { buildReminder, normalisePhone, smsLink, whatsappLink, type ReminderTone } from '../lib/reminders'
import { trustFor } from '../lib/trust'
import { updateCustomer } from '../db/repo'
import { LANGUAGES } from '../i18n/strings'
import { Icon } from '../components/Icon'
import { Avatar, TopBar, TrustBadge } from '../components/ui'
import type { Language } from '../lib/types'

export function RemindPage() {
  const { t, lang, profile, customers, summaries, now, toast } = useApp()
  const [params] = useSearchParams()
  const focus = params.get('customer')
  const [tone, setTone] = useState<ReminderTone>('gentle')
  const [msgLang, setMsgLang] = useState<Language>(lang)
  const [open, setOpen] = useState<string | null>(focus)

  const owing = useMemo(
    () =>
      customers
        .map((c) => ({ c, s: summaries.get(c.id)! }))
        .filter((r) => r.s && r.s.balanceMinor > 0)
        .sort((a, b) => {
          if (focus) {
            if (a.c.id === focus) return -1
            if (b.c.id === focus) return 1
          }
          return b.s.maxDaysOverdue - a.s.maxDaysOverdue || b.s.balanceMinor - a.s.balanceMinor
        }),
    [customers, summaries, focus],
  )

  const markSent = (id: string) => void updateCustomer(id, { lastRemindedAt: new Date().toISOString() })

  return (
    <>
      <TopBar title={t('remind.title')} />
      <div className="page">
        <p className="muted">{t('remind.lead')}</p>
        <div className="form-row">
          <div className="field">
            <span className="label" id="tone-label">
              {t('remind.preview')}
            </span>
            <div className="segmented" role="group" aria-labelledby="tone-label">
              <button type="button" aria-pressed={tone === 'gentle'} onClick={() => setTone('gentle')}>
                {t('remind.gentle')}
              </button>
              <button type="button" aria-pressed={tone === 'firm'} onClick={() => setTone('firm')}>
                {t('remind.firm')}
              </button>
            </div>
          </div>
          <div className="field">
            <span className="label" id="mlang-label">
              {t('remind.language')}
            </span>
            <div className="segmented" role="group" aria-labelledby="mlang-label">
              {LANGUAGES.map((l) => (
                <button key={l.code} type="button" aria-pressed={msgLang === l.code} onClick={() => setMsgLang(l.code)}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {owing.length === 0 ? (
          <div className="card empty">
            <Icon name="check" size={40} />
            <p>{t('remind.none')}</p>
          </div>
        ) : (
          <ul className="list stack">
            {owing.map(({ c, s }) => {
              const oldest = s.openCredits[0]
              const text = buildReminder({
                customerName: c.name,
                balanceMinor: s.balanceMinor,
                currency: profile.currency,
                businessName: profile.businessName,
                dueDate: oldest?.dueDate ?? null,
                overdue: s.overdueMinor > 0,
                items: s.openCredits.length === 1 ? oldest?.description : null,
                payNote: profile.payNote,
                language: msgLang,
                tone,
              })
              const expanded = open === c.id
              const hasPhone = Boolean(normalisePhone(c.phone))
              return (
                <li key={c.id} className="card" style={{ borderTop: '1px solid var(--line)' }}>
                  <button type="button" className="list-item" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : c.id)}>
                    <Avatar id={c.id} name={c.name} />
                    <div className="list-main">
                      <div className="list-title">{c.name}</div>
                      <div className="list-sub">
                        <TrustBadge trust={trustFor(s)} />{' '}
                        {s.overdueMinor > 0 ? (s.maxDaysOverdue === 1 ? t('customer.overdueBy1') : t('customer.overdueBy', { days: s.maxDaysOverdue })) : ''}
                        {c.lastRemindedAt ? ` · ${t('remind.reminded', { when: relativeTime(c.lastRemindedAt, now, t) })}` : ''}
                      </div>
                    </div>
                    <div className={`list-amount ${s.overdueMinor > 0 ? 'amount-late' : ''}`}>{formatMoney(s.balanceMinor, profile.currency)}</div>
                  </button>
                  {expanded && (
                    <div className="card-pad stack" style={{ paddingTop: 0 }}>
                      <p className="message-preview">{text}</p>
                      {!hasPhone && (
                        <p className="small muted">
                          {t('remind.noPhone')} <Link to={`/customers/${c.id}`}>{t('customer.edit')}</Link>
                        </p>
                      )}
                      <div className="row-actions">
                        <a
                          className="btn btn-whatsapp"
                          href={whatsappLink(c.phone, text)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => markSent(c.id)}
                        >
                          <Icon name="whatsapp" /> {t('remind.whatsapp')}
                        </a>
                        <a className="btn btn-ghost" href={smsLink(c.phone, text)} onClick={() => markSent(c.id)}>
                          <Icon name="message" /> {t('remind.sms')}
                        </a>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(text)
                              toast(t('remind.copied'))
                              markSent(c.id)
                            } catch {
                              toast(t('common.error', { msg: 'clipboard' }))
                            }
                          }}
                        >
                          <Icon name="copy" /> {t('remind.copy')}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </>
  )
}
