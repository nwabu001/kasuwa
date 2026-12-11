import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useApp } from './state/AppContext'
import { BottomNav } from './components/BottomNav'
import { Toasts } from './components/ui'
import { LogoMark } from './components/Logo'
import { HomePage } from './pages/Home'
import { CustomersPage } from './pages/Customers'
import { CustomerPage } from './pages/Customer'
import { CapturePage } from './pages/Capture'
import { RemindPage } from './pages/Remind'
import { SettingsPage } from './pages/Settings'
import { OnboardingPage } from './pages/Onboarding'
import { NotFoundPage } from './pages/NotFound'

// Sign-in pulls in the backend client, so it loads on demand.
const AccountPage = lazy(() => import('./pages/Account').then((m) => ({ default: m.AccountPage })))

function UpdatePrompt() {
  const { t, toast } = useApp()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW()
  useEffect(() => {
    if (offlineReady) {
      toast(t('common.offlineReady'))
      setOfflineReady(false)
    }
  }, [offlineReady, setOfflineReady, t, toast])
  useEffect(() => {
    if (needRefresh) {
      toast(t('common.update'), { label: t('common.reload'), onAction: () => void updateServiceWorker(true) })
      setNeedRefresh(false)
    }
  }, [needRefresh, setNeedRefresh, t, toast, updateServiceWorker])
  return null
}

export function App() {
  const { ready, onboarded, t } = useApp()
  const location = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  if (!ready) {
    return (
      <div className="loading" aria-busy="true">
        <LogoMark size={72} />
      </div>
    )
  }

  if (!onboarded && location.pathname !== '/account') {
    return (
      <>
        <OnboardingPage />
        <Toasts />
        <UpdatePrompt />
      </>
    )
  }

  return (
    <>
      <a className="skip-link" href="#main">
        {t('app.skip')}
      </a>
      <div className="shell">
        <main id="main">
          <Suspense fallback={<div className="loading" aria-busy="true" />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/customers/:id" element={<CustomerPage />} />
              <Route path="/add" element={<CapturePage />} />
              <Route path="/remind" element={<RemindPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </main>
      </div>
      {onboarded && <BottomNav />}
      <Toasts />
      <UpdatePrompt />
    </>
  )
}
