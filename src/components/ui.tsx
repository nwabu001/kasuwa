/** Small shared building blocks. */
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { Icon } from './Icon'
import { avatarHue, initials, relativeTime } from '../lib/format'
import type { Trust } from '../lib/trust'
import { formatMoney } from '../lib/money'

export function Avatar({ id, name, large }: { id: string; name: string; large?: boolean }) {
  return (
    <span className={`avatar${large ? ' lg' : ''}`} style={{ ['--hue' as string]: avatarHue(id) }} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

export function Money({ minor, className }: { minor: number; className?: string }) {
  const { profile } = useApp()
  return <span className={className}>{formatMoney(minor, profile.currency)}</span>
}

export function TrustBadge({ trust }: { trust: Trust }) {
  const { t } = useApp()
  return (
    <span className={`badge ${trust.level}`}>
      <span className="dot" aria-hidden="true" />
      {t(`trust.${trust.level}`)}
    </span>
  )
}

export function TopBar({ title, back, children }: { title: ReactNode; back?: boolean | string; children?: ReactNode }) {
  const navigate = useNavigate()
  const { t } = useApp()
  return (
    <header className="topbar">
      {back && (
        <button
          type="button"
          className="icon-btn"
          aria-label={t('common.back')}
          onClick={() => (typeof back === 'string' ? navigate(back) : window.history.length > 1 ? navigate(-1) : navigate('/'))}
        >
          <Icon name="back" />
        </button>
      )}
      <h1>{title}</h1>
      {children}
    </header>
  )
}

export function SyncPill() {
  const { syncStatus, t, syncNow, lastSyncedAt, now } = useApp()
  const navigate = useNavigate()
  const label =
    syncStatus === 'syncing'
      ? t('sync.syncing')
      : syncStatus === 'offline'
        ? t('sync.offline')
        : syncStatus === 'error'
          ? t('sync.error')
          : syncStatus === 'local'
            ? t('sync.local')
            : t('sync.synced')
  const icon =
    syncStatus === 'offline' || syncStatus === 'error' ? 'cloudOff' : syncStatus === 'syncing' ? 'sync' : syncStatus === 'local' ? 'install' : 'check'
  return (
    <button
      type="button"
      className={`sync-pill ${syncStatus}`}
      onClick={() => (syncStatus === 'local' ? navigate('/settings#account') : void syncNow())}
      title={lastSyncedAt ? t('settings.lastSynced', { when: relativeTime(lastSyncedAt, now, t) }) : undefined}
      aria-live="polite"
    >
      <Icon name={icon} size={14} className={syncStatus === 'syncing' ? 'spin' : undefined} />
      {label}
    </button>
  )
}

/** A bottom sheet on phones, a centred dialog on larger screens. Traps focus and closes on Escape. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useApp()
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const el = ref.current
    const first = el?.querySelector<HTMLElement>('input, select, textarea, button:not(.sheet-close)')
    ;(first ?? el)?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab' && el) {
        const items = Array.from(el.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea')).filter(
          (n) => n.offsetParent !== null,
        )
        if (!items.length) return
        const firstItem = items[0]
        const last = items[items.length - 1]
        if (e.shiftKey && document.activeElement === firstItem) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          firstItem.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      prev?.focus?.()
    }
  }, [onClose])
  return (
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref} tabIndex={-1}>
        <div className="sheet-grip" aria-hidden="true" />
        <div className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn sheet-close" aria-label={t('common.close')} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function ConfirmSheet({
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  onClose,
}: {
  title: string
  body: ReactNode
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void | Promise<void>
  onClose: () => void
}) {
  const { t } = useApp()
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        <div className="muted">{body}</div>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-primary' : 'btn-primary'}`}
            style={danger ? { background: 'var(--clay-600)' } : undefined}
            onClick={async () => {
              await onConfirm()
              onClose()
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Sheet>
  )
}

export function Toasts() {
  const { toasts, dismissToast } = useApp()
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((x) => (
        <div className="toast" key={x.id}>
          <span>{x.message}</span>
          {x.actionLabel && (
            <button
              type="button"
              onClick={() => {
                x.onAction?.()
                dismissToast(x.id)
              }}
            >
              {x.actionLabel}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

export function Notice({ tone, children }: { tone: 'warn' | 'danger' | 'info'; children: ReactNode }) {
  return (
    <div className={`notice ${tone}`} role={tone === 'info' ? undefined : 'alert'}>
      <Icon name={tone === 'info' ? 'info' : 'alert'} size={18} />
      <div>{children}</div>
    </div>
  )
}
