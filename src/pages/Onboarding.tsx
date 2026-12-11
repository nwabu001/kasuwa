import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { saveProfile } from '../db/repo'
import { CURRENCIES, formatMoney } from '../lib/money'
import { LANGUAGES } from '../i18n/strings'
import { Icon } from '../components/Icon'
import { LogoMark } from '../components/Logo'

export function OnboardingPage() {
  const { t, profile, finishOnboarding, backendEnabled } = useApp()
  const [businessName, setBusinessName] = useState(profile.businessName)
  const [currency, setCurrency] = useState(profile.currency)

  const example = profile.language === 'pcm' ? 'Mama Ngozi carry 3 bags rice for credit, 45k' : 'Mama Ngozi took 3 bags of rice on credit, 45k'

  return (
    <main className="onboarding" id="main">
      <div className="brand">
        <LogoMark size={52} />
        <span className="wordmark" style={{ fontSize: 26 }}>
          Kasuwa
        </span>
      </div>
      <div className="stack">
        <h1>{t('app.tagline')}</h1>
        <p className="lead">{t('onb.lead')}</p>
      </div>

      <div className="stack" aria-hidden="true">
        <div className="demo-bubble">
          <Icon name="mic" size={16} /> “{example}”
        </div>
        <div className="card demo-result">
          <span className="entry-icon credit">
            <Icon name="arrowUp" size={18} />
          </span>
          <div>
            <b>Mama Ngozi</b>
            <div className="small muted">3 bags of rice</div>
          </div>
          <b>{formatMoney(4_500_000, currency)}</b>
        </div>
      </div>

      <form
        className="card card-pad form"
        onSubmit={async (e) => {
          e.preventDefault()
          await saveProfile({ businessName: businessName.trim(), currency })
          await finishOnboarding()
        }}
      >
        <div className="field">
          <span className="label" id="lang-label">
            {t('onb.language')}
          </span>
          <div className="segmented" role="group" aria-labelledby="lang-label">
            {LANGUAGES.map((l) => (
              <button key={l.code} type="button" aria-pressed={profile.language === l.code} onClick={() => void saveProfile({ language: l.code })}>
                {l.label}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="o-shop">{t('onb.shop')}</label>
          <input
            id="o-shop"
            className="input"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder={t('onb.shopPlaceholder')}
            maxLength={80}
            aria-describedby="o-shop-hint"
          />
          <span className="hint" id="o-shop-hint">
            {t('onb.shopHint')}
          </span>
        </div>
        <div className="field">
          <label htmlFor="o-cur">{t('onb.currency')}</label>
          <select id="o-cur" className="select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.symbol} {c.name}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-primary btn-block">
          {t('onb.start')} <Icon name="chevron" size={18} />
        </button>
        {backendEnabled && (
          <Link to="/account" className="btn btn-ghost btn-block">
            {t('onb.haveAccount')}
          </Link>
        )}
      </form>
      <p className="small muted center">{t('onb.privacy')}</p>
    </main>
  )
}
