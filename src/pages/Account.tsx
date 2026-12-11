import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { authErrorMessage, backend, currentUser, type SessionUser } from '../lib/backend'
import { Icon } from '../components/Icon'
import { LogoMark } from '../components/Logo'
import { Notice, TopBar } from '../components/ui'

type Mode = 'in' | 'up'
type AuthResult = { error?: { code?: string; status?: number; message?: string } | null }

export function AccountPage() {
  const { t, backendEnabled, user, linkAccount, toast, onboarded, finishOnboarding } = useApp()
  const navigate = useNavigate()
  const [mode, setMode] = useState<Mode>(onboarded ? 'up' : 'in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [pending, setPending] = useState<SessionUser | null>(null)

  const done = async (u: SessionUser, replace = false) => {
    const r = await linkAccount(u, replace)
    if (r === 'conflict') {
      setPending(u)
      return
    }
    await finishOnboarding()
    toast(t('auth.done'))
    navigate('/', { replace: true })
  }

  const submit = async () => {
    setError(null)
    setInfo(null)
    if (!email.trim() || password.length < 8 || (mode === 'up' && !name.trim())) {
      setError(password.length < 8 ? authErrorMessage({ code: 'PASSWORD_TOO_SHORT' }) : authErrorMessage({ code: 'INVALID_EMAIL' }))
      return
    }
    setBusy(true)
    try {
      const auth = backend().auth
      const res: AuthResult =
        mode === 'up'
          ? await auth.signUp.email({ email: email.trim(), password, name: name.trim() })
          : await auth.signIn.email({ email: email.trim(), password })
      if (res.error) {
        setError(authErrorMessage(res.error))
        return
      }
      const u = await currentUser()
      if (!u) {
        // Some setups ask people to confirm their email first.
        setInfo(t('auth.checkEmail'))
        setMode('in')
        return
      }
      await done(u)
    } catch {
      setError(authErrorMessage({ status: 0 }))
    } finally {
      setBusy(false)
    }
  }

  if (!backendEnabled) {
    return (
      <>
        <TopBar title={t('auth.title')} back />
        <div className="page">
          <Notice tone="info">{t('auth.noBackend')}</Notice>
          <Link to="/" className="btn btn-primary">
            {t('common.goHome')}
          </Link>
        </div>
      </>
    )
  }

  if (user && !pending) {
    return (
      <>
        <TopBar title={t('auth.title')} back />
        <div className="page">
          <Notice tone="info">{t('settings.signedInAs', { email: user.email ?? '' })}</Notice>
          <Link to="/settings" className="btn btn-primary">
            {t('settings.title')}
          </Link>
        </div>
      </>
    )
  }

  if (pending) {
    return (
      <>
        <TopBar title={t('auth.title')} />
        <div className="page">
          <Notice tone="warn">{t('auth.otherBook')}</Notice>
          <button type="button" className="btn btn-primary" onClick={() => void done(pending, true)}>
            {t('auth.replace')}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={async () => {
              try {
                await backend().auth.signOut()
              } catch {
                // Nothing to undo locally.
              }
              setPending(null)
              navigate('/', { replace: true })
            }}
          >
            {t('auth.keep')}
          </button>
        </div>
      </>
    )
  }

  return (
    <>
      <TopBar title={t('auth.title')} back />
      <div className="page">
        <div className="center stack" style={{ justifyItems: 'center' }}>
          <LogoMark size={56} />
          <p className="muted">{t('auth.lead')}</p>
        </div>
        <div className="segmented" role="group" aria-label={t('auth.title')}>
          <button type="button" aria-pressed={mode === 'in'} onClick={() => setMode('in')}>
            {t('auth.signIn')}
          </button>
          <button type="button" aria-pressed={mode === 'up'} onClick={() => setMode('up')}>
            {t('auth.signUp')}
          </button>
        </div>
        <form
          className="card card-pad form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          {mode === 'up' && (
            <div className="field">
              <label htmlFor="a-name">{t('auth.name')}</label>
              <input id="a-name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
          )}
          <div className="field">
            <label htmlFor="a-email">{t('auth.email')}</label>
            <input
              id="a-email"
              className="input"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="a-pass">{t('auth.password')}</label>
            <input
              id="a-pass"
              className="input"
              type="password"
              autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
              aria-describedby="a-pass-hint"
            />
            <span className="hint" id="a-pass-hint">
              {t('auth.passwordHint')}
            </span>
          </div>
          {error && <Notice tone="danger">{error}</Notice>}
          {info && <Notice tone="info">{info}</Notice>}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? t('auth.busy') : mode === 'up' ? t('auth.submitUp') : t('auth.submitIn')}
          </button>
        </form>
        <button type="button" className="btn btn-ghost" onClick={() => (onboarded ? navigate(-1) : navigate('/', { replace: true }))}>
          {t('auth.later')}
        </button>
        <p className="small muted center">
          <Icon name="info" size={14} /> {t('onb.privacy')}
        </p>
      </div>
    </>
  )
}
