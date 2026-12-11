import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { dashboard } from '../lib/ledger'
import { formatMoney, formatMoneyShort } from '../lib/money'
import { relativeTime, shortDate, timeOfDay } from '../lib/format'
import { parseISODate } from '../lib/dates'
import { trustFor } from '../lib/trust'
import { seedDemo } from '../lib/demo'
import { Icon } from '../components/Icon'
import { LogoMark } from '../components/Logo'
import { Avatar, SyncPill, TrustBadge } from '../components/ui'

export function HomePage() {
  const { t, profile, customers, entries, summaries, customerById, now, toast } = useApp()
  const navigate = useNavigate()
  const [quick, setQuick] = useState('')
  const d = useMemo(() => dashboard(customers, entries, now), [customers, entries, now])
  const cur = profile.currency

  const attention = useMemo(
    () =>
      [...summaries.values()]
        .filter((s) => s.overdueMinor > 0)
        .sort((a, b) => b.maxDaysOverdue - a.maxDaysOverdue || b.overdueMinor - a.overdueMinor)
        .slice(0, 5),
    [summaries],
  )
  const recent = useMemo(
    () => [...entries].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt)).slice(0, 6),
    [entries],
  )

  const greeting = t('home.greeting', { part: t(`home.${timeOfDay(now)}`) })
  const maxDay = Math.max(1, ...d.collectedByDay.map((x) => x.minor))
  const agingTotal = d.aging.notDue + d.aging.late1to7 + d.aging.late8to30 + d.aging.late31plus
  const agingParts = [
    { key: 'home.notDue', value: d.aging.notDue, color: 'var(--green-600)' },
    { key: 'home.late7', value: d.aging.late1to7, color: 'var(--gold-500)' },
    { key: 'home.late30', value: d.aging.late8to30, color: '#e07a3f' },
    { key: 'home.late31', value: d.aging.late31plus, color: 'var(--clay-600)' },
  ] as const

  const submitQuick = () => {
    const text = quick.trim()
    navigate(text ? `/add?text=${encodeURIComponent(text)}` : '/add')
  }

  const empty = customers.length === 0

  return (
    <>
      <header className="topbar">
        <LogoMark size={34} />
        <h1>
          <span className="visually-hidden">Kasuwa. </span>
          {profile.businessName || greeting}
        </h1>
        <SyncPill />
      </header>

      <div className="page">
        {!empty && (
          <section className="hero" aria-labelledby="owed-label">
            <p className="hero-label" id="owed-label">
              {t('home.owedToYou')}
            </p>
            <p className="hero-amount">{formatMoney(d.totalOwedMinor, cur)}</p>
            <p className="hero-sub">{d.customersOwing === 1 ? t('home.customersOwingOne') : t('home.customersOwing', { n: d.customersOwing })}</p>
            <div className="hero-stats">
              <div className={`hero-stat${d.overdueMinor > 0 ? ' warn' : ''}`}>
                <small>{t('home.overdue')}</small>
                <b>{formatMoney(d.overdueMinor, cur)}</b>
                <small>{t('home.overdueCount', { n: d.customersOverdue })}</small>
              </div>
              <div className="hero-stat">
                <small>{t('home.collectedWeek')}</small>
                <b>{formatMoney(d.collectedThisWeekMinor, cur)}</b>
                {d.collectionRate != null && <small>{t('home.collectionRate', { pct: Math.round(d.collectionRate * 100) })}</small>}
              </div>
            </div>
          </section>
        )}

        <form
          className="quick"
          onSubmit={(e) => {
            e.preventDefault()
            submitQuick()
          }}
        >
          <label htmlFor="quick" className="visually-hidden">
            {t('home.quickPlaceholder')}
          </label>
          <input
            id="quick"
            value={quick}
            onChange={(e) => setQuick(e.target.value)}
            placeholder={t('home.quickPlaceholder')}
            autoComplete="off"
            enterKeyHint="go"
          />
          {quick.trim() ? (
            <button type="submit" className="mic-btn" aria-label={t('capture.save')}>
              <Icon name="chevron" />
            </button>
          ) : (
            <Link to="/add?voice=1" className="mic-btn" aria-label={t('capture.tapToSpeak')}>
              <Icon name="mic" />
            </Link>
          )}
        </form>

        {empty && (
          <section className="card empty">
            <LogoMark size={64} />
            <h2>{t('home.emptyTitle')}</h2>
            <p>{t('home.emptyBody')}</p>
            <Link to="/add?voice=1" className="btn btn-primary btn-block">
              <Icon name="mic" /> {t('capture.tapToSpeak')}
            </Link>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={async () => {
                await seedDemo(undefined, new Date())
                toast(t('home.demoAdded'))
              }}
            >
              <Icon name="sparkle" /> {t('home.tryDemo')}
            </button>
          </section>
        )}

        {attention.length > 0 && (
          <section aria-labelledby="attention">
            <h2 className="section-title" id="attention">
              {t('home.attention')}
              <Link to="/remind">{t('nav.remind')}</Link>
            </h2>
            <ul className="card list" style={{ marginTop: 14 }}>
              {attention.map((s) => {
                const c = customerById.get(s.customerId)
                if (!c) return null
                return (
                  <li key={s.customerId}>
                    <Link to={`/customers/${c.id}`} className="list-item">
                      <Avatar id={c.id} name={c.name} />
                      <div className="list-main">
                        <div className="list-title">{c.name}</div>
                        <div className="list-sub">
                          <TrustBadge trust={trustFor(s)} />{' '}
                          {s.maxDaysOverdue === 1 ? t('customer.overdueBy1') : t('customer.overdueBy', { days: s.maxDaysOverdue })}
                        </div>
                      </div>
                      <div className="list-amount amount-late">
                        {formatMoney(s.balanceMinor, cur)}
                        <small>
                          {t('home.overdue')}: {formatMoneyShort(s.overdueMinor, cur)}
                        </small>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {d.dueSoon.length > 0 && (
          <section aria-labelledby="due-soon">
            <h2 className="section-title" id="due-soon">
              {t('home.dueSoon')}
            </h2>
            <ul className="card list" style={{ marginTop: 14 }}>
              {d.dueSoon.slice(0, 5).map((x) => {
                const c = customerById.get(x.customerId)
                if (!c) return null
                return (
                  <li key={`${x.customerId}-${x.dueDate}`}>
                    <Link to={`/customers/${c.id}`} className="list-item">
                      <Avatar id={c.id} name={c.name} />
                      <div className="list-main">
                        <div className="list-title">{c.name}</div>
                        <div className="list-sub">{t('customer.dueOn', { date: shortDate(x.dueDate) })}</div>
                      </div>
                      <div className="list-amount">{formatMoney(x.outstandingMinor, cur)}</div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {!empty && (
          <section className="card card-pad" aria-labelledby="week-chart">
            <div className="spread">
              <h2 className="section-title" id="week-chart" style={{ margin: 0 }}>
                {t('home.week')}
              </h2>
              <b>{formatMoney(d.collectedThisWeekMinor, cur)}</b>
            </div>
            <div className="bars" role="img" aria-label={d.collectedByDay.map((x) => `${shortDate(x.date)}: ${formatMoney(x.minor, cur)}`).join(', ')}>
              {d.collectedByDay.map((x) => (
                <div className="bar" key={x.date}>
                  <div className={`bar-fill${x.minor === 0 ? ' zero' : ''}`} style={{ height: `${Math.max(4, (x.minor / maxDay) * 100)}%` }} />
                  <small>{parseISODate(x.date).toLocaleDateString('en-GB', { weekday: 'narrow' })}</small>
                </div>
              ))}
            </div>
            <div className="stats" style={{ marginTop: 14 }}>
              <div>
                <small className="muted small">{t('home.creditWeek')}</small>
                <div style={{ fontWeight: 800 }}>{formatMoney(d.creditThisWeekMinor, cur)}</div>
              </div>
              <div>
                <small className="muted small">{t('home.collectedWeek')}</small>
                <div style={{ fontWeight: 800 }}>{formatMoney(d.collectedThisWeekMinor, cur)}</div>
              </div>
            </div>
          </section>
        )}

        {agingTotal > 0 && (
          <section className="card card-pad aging" aria-labelledby="aging">
            <h2 className="section-title" id="aging" style={{ margin: 0 }}>
              {t('home.aging')}
            </h2>
            <div className="aging-bar" role="img" aria-label={agingParts.map((p) => `${t(p.key)}: ${formatMoney(p.value, cur)}`).join(', ')}>
              {agingParts.map((p) => (p.value > 0 ? <span key={p.key} style={{ width: `${(p.value / agingTotal) * 100}%`, background: p.color }} /> : null))}
            </div>
            <div className="aging-legend">
              {agingParts.map((p) => (
                <span key={p.key}>
                  <i style={{ background: p.color }} />
                  {t(p.key)}
                  <b>{formatMoneyShort(p.value, cur)}</b>
                </span>
              ))}
            </div>
          </section>
        )}

        {recent.length > 0 && (
          <section aria-labelledby="recent">
            <h2 className="section-title" id="recent">
              {t('home.recent')}
              <Link to="/customers">{t('home.seeAll')}</Link>
            </h2>
            <ul className="card list" style={{ marginTop: 14 }}>
              {recent.map((e) => {
                const c = customerById.get(e.customerId)
                if (!c) return null
                return (
                  <li key={e.id}>
                    <Link to={`/customers/${c.id}`} className="list-item">
                      <span className={`entry-icon ${e.kind}`}>
                        <Icon name={e.kind === 'credit' ? 'arrowUp' : 'arrowDown'} size={18} />
                      </span>
                      <div className="list-main">
                        <div className="list-title">
                          {c.name}{' '}
                          <span className="muted" style={{ fontWeight: 500 }}>
                            {e.kind === 'credit' ? t('common.took') : t('common.paid')}
                          </span>
                        </div>
                        <div className="list-sub">
                          {e.description ? `${e.description} · ` : ''}
                          {relativeTime(e.occurredAt, now, t)}
                        </div>
                      </div>
                      <div className={`list-amount ${e.kind === 'payment' ? 'amount-paid' : 'amount-owed'}`}>
                        {e.kind === 'payment' ? '+' : ''}
                        {formatMoney(e.amountMinor, cur)}
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}
