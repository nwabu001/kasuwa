import { NavLink } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { Icon, type IconName } from './Icon'

export function BottomNav() {
  const { t } = useApp()
  const items: Array<{ to: string; label: string; icon: IconName; end?: boolean; add?: boolean }> = [
    { to: '/', label: t('nav.home'), icon: 'home', end: true },
    { to: '/customers', label: t('nav.customers'), icon: 'users' },
    { to: '/add?voice=1', label: t('nav.add'), icon: 'mic', add: true },
    { to: '/remind', label: t('nav.remind'), icon: 'bell' },
    { to: '/settings', label: t('nav.settings'), icon: 'settings' },
  ]
  return (
    <nav className="bottom-nav" aria-label="Main">
      <ul>
        {items.map((it) => (
          <li key={it.to}>
            <NavLink to={it.to} end={it.end} className={it.add ? 'add-btn' : undefined} aria-label={it.add ? it.label : undefined}>
              <Icon name={it.icon} size={it.add ? 28 : 24} />
              <span>{it.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
