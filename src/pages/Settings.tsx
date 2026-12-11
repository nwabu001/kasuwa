import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { CURRENCIES } from '../lib/money'
import { relativeTime } from '../lib/format'
import { clearLedger, exportBackup, importBackup, saveProfile, toCSV } from '../db/repo'
import { LANGUAGES } from '../i18n/strings'
import { canInstall, onInstallChange, promptInstall } from '../lib/install'
import { Icon } from '../components/Icon'
import { Logo } from '../components/Logo'
import { ConfirmSheet, Notice, TopBar } from '../components/ui'

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function SettingsPage() {
  const app = useApp()
  const { t, profile, user, backendEnabled, online, syncStatus, syncError, lastSyncedAt, dirtyCount, syncNow, signOut, customers, entries, now, toast } = app
  const [businessName, setBusinessName] = useState(profile.businessName)
  const [payNote, setPayNote] = useState(profile.payNote)
  const [confirm, setConfirm] = useState<'signout' | 'clear' | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const installable = useSyncExternalStore(onInstallChange, canInstall, () => false)

  useEffect(() => setBusinessName(profile.businessName), [profile.businessName])
  useEffect(() => setPayNote(profile.payNote), [profile.payNote])
  useEffect(() => {
    if (window.location.hash === '#account') document.getElementById('account')?.scrollIntoView()
  }, [])

  const today = new Date().toISOString().slice(0, 10)

  return (
    <>
      <TopBar title={t('settings.title')} />
      <div className="page">
        <section className="card card-pad form" aria-labelledby="shop-title">
          <h2 className="section-title" id="shop-title" style={{ margin: 0 }}>
            <span>
              <Icon name="shop" size={18} /> {t('settings.shop')}
            </span>
          </h2>
          <div className="field">
            <label htmlFor="s-name">{t('settings.businessName')}</label>
            <input
              id="s-name"
              className="input"
              value={businessName}
              maxLength={80}
              onChange={(e) => setBusinessName(e.target.value)}
              onBlur={() => businessName !== profile.businessName && void saveProfile({ businessName: businessName.trim() })}
            />
          </div>
          <div className="form-row">
            <div className="field">
              <label htmlFor="s-cur">{t('settings.currency')}</label>
              <select id="s-cur" className="select" value={profile.currency} onChange={(e) => void saveProfile({ currency: e.target.value })}>
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.symbol} {c.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="s-lang">{t('settings.language')}</label>
              <select id="s-lang" className="select" value={profile.language} onChange={(e) => void saveProfile({ language: e.target.value as 'en' | 'pcm' })}>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="s-pay">{t('settings.payNote')}</label>
            <textarea
              id="s-pay"
              className="textarea"
              rows={2}
              maxLength={200}
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              onBlur={() => payNote !== profile.payNote && void saveProfile({ payNote: payNote.trim() })}
              aria-describedby="s-pay-hint"
            />
            <span className="hint" id="s-pay-hint">
              {t('settings.payNoteHint')}
            </span>
          </div>
        </section>

        <section className="card card-pad stack" id="account" aria-labelledby="account-title">
          <h2 className="section-title" id="account-title" style={{ margin: 0 }}>
            <span>
              <Icon name="cloud" size={18} /> {t('settings.account')}
            </span>
          </h2>
          {!backendEnabled ? (
            <Notice tone="info">{t('settings.noBackend')}</Notice>
          ) : user ? (
            <>
              <p>
                <b>{t('settings.signedInAs', { email: user.email ?? user.name ?? '' })}</b>
              </p>
              <p className="small muted">{lastSyncedAt ? t('settings.lastSynced', { when: relativeTime(lastSyncedAt, now, t) }) : t('settings.neverSynced')}</p>
              {dirtyCount > 0 && <p className="small muted">{t('settings.pending', { n: dirtyCount })}</p>}
              {!online && <Notice tone="warn">{t('settings.offline')}</Notice>}
              {syncStatus === 'error' && syncError && <Notice tone="warn">{t('common.error', { msg: syncError })}</Notice>}
              <div className="row-actions">
                <button type="button" className="btn btn-soft" onClick={() => void syncNow()} disabled={!online || syncStatus === 'syncing'}>
                  <Icon name="sync" size={18} className={syncStatus === 'syncing' ? 'spin' : undefined} /> {t('settings.syncNow')}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setConfirm('signout')}>
                  {t('settings.signOut')}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="small muted">{t('settings.localOnly')}</p>
              <Link to="/account" className="btn btn-primary btn-block">
                <Icon name="user" size={18} /> {t('settings.signIn')}
              </Link>
            </>
          )}
        </section>

        <section className="card" aria-labelledby="data-title">
          <h2 className="section-title card-pad" id="data-title" style={{ margin: 0, paddingBottom: 4 }}>
            {t('settings.data')}
          </h2>
          <ul className="list">
            <li>
              <button
                type="button"
                className="settings-row"
                onClick={() => download(`kasuwa-${today}.csv`, toCSV(customers, entries), 'text/csv;charset=utf-8')}
              >
                <Icon name="download" />
                <span className="grow">{t('settings.exportCsv')}</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                className="settings-row"
                onClick={async () => download(`kasuwa-backup-${today}.json`, JSON.stringify(await exportBackup(), null, 1), 'application/json')}
              >
                <Icon name="wallet" />
                <span className="grow">{t('settings.backup')}</span>
              </button>
            </li>
            <li>
              <button type="button" className="settings-row" onClick={() => fileRef.current?.click()}>
                <Icon name="upload" />
                <span className="grow">{t('settings.restore')}</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  try {
                    const r = await importBackup(JSON.parse(await file.text()))
                    toast(t('settings.restored', { c: r.customers, e: r.entries }))
                  } catch (err) {
                    toast(t('common.error', { msg: err instanceof Error ? err.message : String(err) }))
                  }
                }}
              />
            </li>
            {installable && (
              <li>
                <button type="button" className="settings-row" onClick={() => void promptInstall()}>
                  <Icon name="install" />
                  <span className="grow">
                    {t('settings.install')}
                    <br />
                    <span className="small muted">{t('settings.installHint')}</span>
                  </span>
                </button>
              </li>
            )}
            {!user && customers.length > 0 && (
              <li>
                <button type="button" className="settings-row" style={{ color: 'var(--clay-600)' }} onClick={() => setConfirm('clear')}>
                  <Icon name="trash" />
                  <span className="grow">{t('settings.clear')}</span>
                </button>
              </li>
            )}
          </ul>
        </section>

        <section className="card card-pad stack" aria-labelledby="about-title">
          <Logo size={36} />
          <h2 className="visually-hidden" id="about-title">
            {t('settings.about')}
          </h2>
          <p className="small muted">{t('settings.aboutBody')}</p>
          <p className="small muted">{t('settings.version', { v: __APP_VERSION__ })}</p>
        </section>
      </div>

      {confirm === 'signout' && (
        <ConfirmSheet
          title={t('settings.signOut')}
          body={
            <>
              <p>{t('settings.signOutConfirm')}</p>
              {dirtyCount > 0 && (
                <div style={{ marginTop: 12 }}>
                  <Notice tone="danger">{t('settings.signOutUnsynced', { n: dirtyCount })}</Notice>
                </div>
              )}
            </>
          }
          confirmLabel={t('settings.signOut')}
          danger={dirtyCount > 0}
          onClose={() => setConfirm(null)}
          onConfirm={signOut}
        />
      )}
      {confirm === 'clear' && (
        <ConfirmSheet
          title={t('settings.clear')}
          body={t('settings.clearConfirm')}
          confirmLabel={t('common.delete')}
          danger
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            await clearLedger()
            toast(t('settings.cleared'))
          }}
        />
      )}
    </>
  )
}
