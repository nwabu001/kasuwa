import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { formatMoney } from '../lib/money'
import { relativeTime, shortDate } from '../lib/format'
import { trustFor } from '../lib/trust'
import { addCustomer } from '../db/repo'
import { Icon } from '../components/Icon'
import { Avatar, Sheet, TopBar, TrustBadge } from '../components/ui'
import { CustomerForm } from '../components/CustomerForm'

type Sort = 'owed' | 'overdue' | 'name' | 'recent'

export function CustomersPage() {
  const { t, customers, summaries, profile, now } = useApp()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('owed')
  const [adding, setAdding] = useState(false)

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = customers
      .filter((c) => !needle || c.name.toLowerCase().includes(needle) || (c.phone ?? '').replace(/\s/g, '').includes(needle.replace(/\s/g, '')))
      .map((c) => ({ c, s: summaries.get(c.id)! }))
      .filter((r) => r.s)
    list.sort((a, b) => {
      switch (sort) {
        case 'owed':
          return b.s.balanceMinor - a.s.balanceMinor || a.c.name.localeCompare(b.c.name)
        case 'overdue':
          return b.s.maxDaysOverdue - a.s.maxDaysOverdue || b.s.overdueMinor - a.s.overdueMinor
        case 'name':
          return a.c.name.localeCompare(b.c.name)
        case 'recent':
          return (b.s.lastActivityAt ?? b.c.createdAt).localeCompare(a.s.lastActivityAt ?? a.c.createdAt)
      }
    })
    return list
  }, [customers, summaries, q, sort])

  const sorts: Array<[Sort, string]> = [
    ['owed', t('customers.sortOwed')],
    ['overdue', t('customers.sortOverdue')],
    ['recent', t('customers.sortRecent')],
    ['name', t('customers.sortName')],
  ]

  return (
    <>
      <TopBar title={t('customers.title')}>
        <button type="button" className="btn btn-soft btn-sm" onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} /> {t('customers.add')}
        </button>
      </TopBar>
      <div className="page">
        <div className="quick" style={{ boxShadow: 'var(--shadow-sm)' }}>
          <Icon name="search" size={20} className="muted" />
          <label htmlFor="search" className="visually-hidden">
            {t('customers.search')}
          </label>
          <input id="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('customers.search')} autoComplete="off" />
        </div>
        <div className="chips" role="group" aria-label="Sort">
          {sorts.map(([key, label]) => (
            <button key={key} type="button" className="chip" aria-pressed={sort === key} onClick={() => setSort(key)}>
              {label}
            </button>
          ))}
        </div>

        {customers.length === 0 ? (
          <div className="card empty">
            <Icon name="users" size={40} />
            <p>{t('customers.empty')}</p>
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
              <Icon name="plus" /> {t('customers.add')}
            </button>
          </div>
        ) : rows.length === 0 ? (
          <p className="center muted">{t('customers.noMatch', { q })}</p>
        ) : (
          <>
            <p className="small muted" aria-live="polite">
              {t('customers.total', { n: rows.length })}
            </p>
            <ul className="card list">
              {rows.map(({ c, s }) => {
                const trust = trustFor(s)
                const sub =
                  s.overdueMinor > 0
                    ? s.maxDaysOverdue === 1
                      ? t('customer.overdueBy1')
                      : t('customer.overdueBy', { days: s.maxDaysOverdue })
                    : s.nextDueDate && s.balanceMinor > 0
                      ? t('customer.dueOn', { date: shortDate(s.nextDueDate) })
                      : s.lastActivityAt
                        ? relativeTime(s.lastActivityAt, now, t)
                        : ''
                return (
                  <li key={c.id}>
                    <Link to={`/customers/${c.id}`} className="list-item">
                      <Avatar id={c.id} name={c.name} />
                      <div className="list-main">
                        <div className="list-title">{c.name}</div>
                        <div className="list-sub">
                          <TrustBadge trust={trust} /> {sub}
                        </div>
                      </div>
                      <div className={`list-amount ${s.overdueMinor > 0 ? 'amount-late' : s.balanceMinor <= 0 ? 'amount-paid' : ''}`}>
                        {s.balanceMinor === 0 ? t('customer.settled') : formatMoney(s.balanceMinor, profile.currency)}
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>

      {adding && (
        <Sheet title={t('customers.add')} onClose={() => setAdding(false)}>
          <CustomerForm
            onCancel={() => setAdding(false)}
            onSubmit={async (v) => {
              const c = await addCustomer(v)
              setAdding(false)
              navigate(`/customers/${c.id}`)
            }}
          />
        </Sheet>
      )}
    </>
  )
}
