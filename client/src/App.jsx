import { AnimatePresence, MotionConfig } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ChatWidget } from './components/chat/ChatWidget'
import { Footer } from './components/layout/Footer'
import { MobileBottomNav } from './components/layout/MobileBottomNav'
import { Navbar } from './components/layout/Navbar'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { ToastContainer } from './components/ui/ToastContainer'
import { AppProvider, useApp } from './context/AppContext'
import { LanguageProvider, useLanguage } from './context/LanguageContext'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'

// Route-level code splitting keeps landing page fast (heavy libs load only when needed)
const PrintPage = lazy(() => import('./pages/PrintPage').then((m) => ({ default: m.PrintPage })))
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
)
const LocationPage = lazy(() =>
  import('./pages/LocationPage').then((m) => ({ default: m.LocationPage }))
)
const TrackPage = lazy(() => import('./pages/TrackPage').then((m) => ({ default: m.TrackPage })))
const AccountPage = lazy(() =>
  import('./pages/AccountPage').then((m) => ({ default: m.AccountPage }))
)
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })))

function PageFallback() {
  const { lang } = useLanguage()
  return (
    <div className="min-h-[55vh] flex items-center justify-center text-blue-700 gap-2.5">
      <Loader2 className="w-5 h-5 animate-spin" />
      <span className="text-sm font-semibold">{lang === 'te' ? 'లోడ్ అవుతోంది…' : 'Loading…'}</span>
    </div>
  )
}

const ROUTE_TITLES = {
  '/': {
    en: 'FastPrintout — AI-Powered Online Document Printing',
    te: 'ఫాస్ట్‌ప్రింటౌట్ — ఆన్‌లైన్ డాక్యుమెంట్ ప్రింటింగ్',
    private: false,
  },
  '/print': {
    en: 'Upload & Print Documents | FastPrintout',
    te: 'డాక్యుమెంట్ అప్‌లోడ్ & ప్రింట్ | ఫాస్ట్‌ప్రింటౌట్',
    private: false,
  },
  '/location': {
    en: 'Pickup & Delivery Location | FastPrintout',
    te: 'పికప్ & డెలివరీ లొకేషన్ | ఫాస్ట్‌ప్రింటౌట్',
    private: false,
  },
  '/track': {
    en: 'Track Your Order | FastPrintout',
    te: 'మీ ఆర్డర్ ట్రాక్ చేయండి | ఫాస్ట్‌ప్రింటౌట్',
    private: false,
  },
  '/account': {
    en: 'Customer Account | FastPrintout',
    te: 'కస్టమర్ ఖాతా | ఫాస్ట్‌ప్రింటౌట్',
    private: true,
  },
  '/admin': {
    en: 'Staff Console | FastPrintout',
    te: 'అడ్మిన్ కన్సోల్ | ఫాస్ట్‌ప్రింటౌట్',
    private: true,
  },
}

function RouteMetaManager() {
  const { pathname } = useLocation()
  const { lang } = useLanguage()

  useEffect(() => {
    const isCheckout = pathname.startsWith('/checkout/')
    const entry = isCheckout
      ? {
          en: 'Secure Checkout | FastPrintout',
          te: 'సురక్షిత చెక్‌అవుట్ | ఫాస్ట్‌ప్రింటౌట్',
          private: true,
        }
      : ROUTE_TITLES[pathname] || {
          en: 'Page Not Found | FastPrintout',
          te: 'పేజీ కనుగొనబడలేదు | ఫాస్ట్‌ప్రింటౌట్',
          private: true,
        }

    document.title = lang === 'te' ? entry.te : entry.en
    document.documentElement.lang = lang === 'te' ? 'te' : 'en'

    let robotsMeta = document.querySelector('meta[name="robots"]')
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta')
      robotsMeta.setAttribute('name', 'robots')
      document.head.appendChild(robotsMeta)
    }
    robotsMeta.setAttribute('content', entry.private ? 'noindex, nofollow' : 'index, follow')
  }, [pathname, lang])

  return null
}

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const target = document.querySelector(hash)
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' })
        return
      }
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

function RequireCustomerAuth({ children }) {
  const { user } = useApp()
  const location = useLocation()

  if (!user) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`)
    return <Navigate to={`/account?next=${next}`} replace />
  }
  return children
}

function AppShell() {
  const location = useLocation()
  const { lang } = useLanguage()

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-blue-600 focus:text-white focus:font-bold"
      >
        {lang === 'te' ? 'ప్రధాన విషయానికి వెళ్లండి' : 'Skip to main content'}
      </a>

      <ScrollToTop />
      <RouteMetaManager />
      <Navbar />
      <ToastContainer />

      <main id="main-content" className="flex-1">
        <ErrorBoundary>
          <Suspense fallback={<PageFallback />}>
            <AnimatePresence mode="wait">
              <Routes location={location} key={location.pathname}>
                <Route path="/" element={<HomePage />} />
                <Route
                  path="/print"
                  element={
                    <RequireCustomerAuth>
                      <PrintPage />
                    </RequireCustomerAuth>
                  }
                />
                <Route path="/checkout/:orderId" element={<CheckoutPage />} />
                <Route path="/location" element={<LocationPage />} />
                <Route
                  path="/track"
                  element={
                    <RequireCustomerAuth>
                      <TrackPage />
                    </RequireCustomerAuth>
                  }
                />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </AnimatePresence>
          </Suspense>
        </ErrorBoundary>
      </main>

      <Footer />
      <ChatWidget />
      <MobileBottomNav />
    </div>
  )
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <LanguageProvider>
        <AppProvider>
          <BrowserRouter>
            <AppShell />
          </BrowserRouter>
        </AppProvider>
      </LanguageProvider>
    </MotionConfig>
  )
}
