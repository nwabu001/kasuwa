import { Link } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { LogoMark } from '../components/Logo'

export function NotFoundPage() {
  const { t } = useApp()
  return (
    <div className="page">
      <div className="card empty" style={{ marginTop: 40 }}>
        <LogoMark size={64} />
        <h1 style={{ fontSize: 20 }}>{t('common.notFound')}</h1>
        <Link to="/" className="btn btn-primary">
          {t('common.goHome')}
        </Link>
      </div>
    </div>
  )
}
