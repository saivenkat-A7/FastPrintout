import { AnimatePresence, motion } from 'framer-motion'
import {
  BarChart3,
  Bell,
  BellOff,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Package,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AdminChartsTab } from '../components/admin/AdminChartsTab'
import { AdminHandoverTab } from '../components/admin/AdminHandoverTab'
import { AdminPaymentsTab } from '../components/admin/AdminPaymentsTab'
import { PricingEditorCard } from '../components/admin/PricingEditorCard'
import { ShopSettingsTab } from '../components/admin/ShopSettingsTab'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { PageTransition } from '../components/ui/MotionPrimitives'
import { useApp } from '../context/AppContext'
import { useLanguage } from '../context/LanguageContext'
import { adminApi, documentsApi } from '../services/api'
import { formatDateTime, formatINR, getStatusColorClasses } from '../utils/format'

const STATUS_OPTIONS = [
  'received',
  'reviewing',
  'printing',
  'ready',
  'out_for_delivery',
  'completed',
  'cancelled',
]

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.16)
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.3)
  } catch {
    // ignore autoplay restriction
  }
}

export function AdminPage() {
  const { t, lang } = useLanguage()
  const {
    backendLive,
    user,
    isAdmin,
    adminLogin,
    adminLogout,
    updateOrderStatus,
    addToast,
  } = useApp()
  const isDeliveryOnly = user?.role === 'delivery'

  // Login form (NO hardcoded passwords)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)

  // Navigation & notifications
  const [activeTab, setActiveTab] = useState('overview')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const seenOrderIdsRef = useRef(new Set())
  const initializedSeenRef = useRef(false)

  // Real data states
  const [overview, setOverview] = useState(null)
  const [orders, setOrders] = useState([])
  const [documents, setDocuments] = useState([])
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(false)

  // Orders filters
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [sortOrder, setSortOrder] = useState('newest')
  const [selectedOrder, setSelectedOrder] = useState(null)

  // Customer filters & modal
  const [custQuery, setCustQuery] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState(null)

  const statusLabel = (s) => {
    if (s === 'reviewing') return lang === 'te' ? 'ఆర్డర్ ఆమోదించబడింది' : 'Order Accepted'
    if (s === 'ready') return lang === 'te' ? 'కలెక్షన్‌కు సిద్ధం' : 'Ready for Collection'
    return t.track.statuses[s] || s
  }

  const loadAll = useCallback(async () => {
    if (!isAdmin || !backendLive || isDeliveryOnly) return
    setLoading(true)
    try {
      const [ovRes, ordRes, docRes, custRes] = await Promise.all([
        adminApi.overview(),
        adminApi.listOrders({
          status: filterStatus,
          q: search,
          from: dateFrom,
          to: dateTo,
          sort: sortOrder,
        }),
        adminApi.listDocuments(),
        adminApi.listCustomers(custQuery),
      ])

      const ov = ovRes.overview
      setOverview(ov)
      setOrders(ordRes.orders || [])
      setDocuments(docRes.documents || [])
      setCustomers(custRes.customers || [])

      // Deduplicated new order notification check
      const incomingIds = (ordRes.orders || []).map((o) => o.order_number)
      if (!initializedSeenRef.current) {
        incomingIds.forEach((id) => seenOrderIdsRef.current.add(id))
        initializedSeenRef.current = true
      } else {
        const brandNew = incomingIds.filter((id) => !seenOrderIdsRef.current.has(id))
        if (brandNew.length > 0) {
          brandNew.forEach((id) => seenOrderIdsRef.current.add(id))
          addToast(
            `${lang === 'te' ? 'కొత్త ఆర్డర్ వచ్చింది' : 'New order received'}: ${brandNew[0]}`
          )
          if (soundEnabled) playNotificationChime()
        }
      }
    } catch (err) {
      addToast(err?.message || 'Failed to load admin data.', 'error')
    } finally {
      setLoading(false)
    }
  }, [isAdmin, backendLive, isDeliveryOnly, filterStatus, search, dateFrom, dateTo, sortOrder, custQuery, addToast, lang, soundEnabled])

  useEffect(() => {
    if (isAdmin && backendLive) {
      loadAll()
    }
  }, [isAdmin, backendLive, loadAll])

  // Poll gently every 30s for new orders while admin console is open
  useEffect(() => {
    if (!isAdmin || !backendLive) return
    const interval = setInterval(loadAll, 30000)
    return () => clearInterval(interval)
  }, [isAdmin, backendLive, loadAll])

  const handleUnlock = async (e) => {
    e.preventDefault()
    setLoginBusy(true)
    setLoginError('')
    try {
      const ok = await adminLogin({ email: email.trim(), password })
      if (!ok) {
        setLoginError(
          lang === 'te'
            ? 'అడ్మిన్ అనుమతి అవసరం. మీ ఖాతాలో role = "admin" ఉండాలి.'
            : 'Administrator access denied. Ensure your Supabase user has role = "admin".'
        )
        return
      }
      setPassword('')
      addToast(lang === 'te' ? 'అడ్మిన్ కన్సోల్ తెరవబడింది.' : 'Admin Console unlocked.')
    } catch (err) {
      setLoginError(err?.message || 'Sign in failed.')
    } finally {
      setLoginBusy(false)
    }
  }

  const handleDownloadSigned = async (fileId) => {
    try {
      const res = await documentsApi.getSignedUrl(fileId)
      if (res?.signedUrl) window.open(res.signedUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      addToast(err?.message || 'Could not generate signed URL.', 'error')
    }
  }

  const handleToggleProcessed = async (doc) => {
    try {
      await adminApi.markDocumentProcessed(doc.id, !doc.processed)
      addToast(doc.processed ? 'Marked as unprocessed.' : 'Document marked processed.')
      loadAll()
    } catch (err) {
      addToast(err?.message || 'Update failed.', 'error')
    }
  }

  const handleDeleteDocument = async (doc) => {
    if (!window.confirm(`Permanently delete ${doc.original_filename}?`)) return
    try {
      await adminApi.deleteDocument(doc.id)
      addToast('Document deleted securely.', 'info')
      loadAll()
    } catch (err) {
      addToast(err?.message || 'Delete failed.', 'error')
    }
  }

  const handlePurgeExpired = async () => {
    try {
      const res = await adminApi.purgeExpiredDocuments()
      addToast(`Purged ${res.deleted || 0} expired document(s).`, 'info')
      loadAll()
    } catch (err) {
      addToast(err?.message || 'Purge failed.', 'error')
    }
  }

  const handleInspectCustomer = async (custId) => {
    try {
      const detail = await adminApi.getCustomer(custId)
      setSelectedCustomer(detail)
    } catch (err) {
      addToast(err?.message || 'Could not load customer details.', 'error')
    }
  }

  const handleToggleCustomerDisabled = async (cust) => {
    try {
      await adminApi.toggleCustomerStatus(cust.id, !cust.is_disabled)
      addToast(cust.is_disabled ? 'Account enabled.' : 'Account disabled.', 'info')
      loadAll()
      if (selectedCustomer?.customer?.id === cust.id) {
        setSelectedCustomer((prev) =>
          prev ? { ...prev, customer: { ...prev.customer, is_disabled: !cust.is_disabled } } : null
        )
      }
    } catch (err) {
      addToast(err?.message || 'Could not update account status.', 'error')
    }
  }

  const navItems = useMemo(
    () => {
      if (isDeliveryOnly) {
        return [
          { id: 'handover', label: lang === 'te' ? 'OTP వెరిఫికేషన్' : 'Order Handover Verification', icon: KeyRound },
        ]
      }
      return [
        { id: 'overview', label: lang === 'te' ? 'అవలోకనం' : 'Overview', icon: LayoutDashboard },
        { id: 'handover', label: lang === 'te' ? 'OTP వెరిఫికేషన్' : 'Order Handover Verification', icon: KeyRound },
        {
          id: 'orders',
          label: lang === 'te' ? 'ఆర్డర్లు' : 'Orders',
          icon: Package,
          badge: overview?.pendingOrders || 0,
        },
        { id: 'documents', label: lang === 'te' ? 'డాక్యుమెంట్లు' : 'Documents', icon: FileText },
        { id: 'fulfillment', label: lang === 'te' ? 'పికప్ & డెలివరీ' : 'Pickup & Delivery', icon: Truck },
        { id: 'pricing', label: lang === 'te' ? 'ధరలు' : 'Pricing', icon: Settings2 },
        { id: 'payments', label: lang === 'te' ? 'చెల్లింపులు' : 'Payments', icon: CreditCard },
        { id: 'customers', label: lang === 'te' ? 'కస్టమర్లు' : 'Customers', icon: Users },
        { id: 'analytics', label: lang === 'te' ? 'విశ్లేషణలు' : 'Analytics', icon: BarChart3 },
      ]
    },
    [lang, overview?.pendingOrders, isDeliveryOnly]
  )

  if (!isAdmin || !backendLive) {
    return (
      <PageTransition className="py-14 sm:py-20 px-4 bg-slate-50/50 min-h-[calc(100vh-4rem)]">
        <Card className="max-w-md mx-auto p-7 sm:p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-blue-400 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">
            {t.admin.loginTitle}
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-600">
            {lang === 'te'
              ? 'సురక్షిత Supabase Admin ఖాతాతో సైన్ ఇన్ చేయండి.'
              : 'Sign in with your authorized Supabase administrator account. No hardcoded passwords are used.'}
          </p>

          {!backendLive ? (
            <div className="mt-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-left text-xs text-amber-900 space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Supabase Backend Required</span>
              </div>
              <p>
                Real admin authentication, analytics, document retention, and customer management
                require your live Supabase keys inside <code>server/.env</code>. Follow{' '}
                <strong>supabase/SETUP.md</strong> to connect and promote your first admin user.
              </p>
            </div>
          ) : (
            <form onSubmit={handleUnlock} className="mt-6 space-y-3 text-left">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t.account.email}
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t.account.password}
                </label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              {loginError && <p className="text-xs font-semibold text-rose-600">{loginError}</p>}
              <Button type="submit" size="lg" className="w-full" disabled={loginBusy}>
                <ShieldCheck className="w-4 h-4" />
                {t.admin.unlock}
              </Button>
            </form>
          )}
        </Card>
      </PageTransition>
    )
  }

  return (
    <PageTransition className="py-6 sm:py-8 pb-28 md:pb-12 bg-slate-50/70 min-h-[calc(100vh-4rem)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Admin Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <Badge tone="emerald" className="mb-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Supabase Admin Live
            </Badge>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
              {t.admin.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                soundEnabled
                  ? 'bg-blue-50 border-blue-200 text-blue-800'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              {soundEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              <span>{soundEnabled ? 'Alerts On' : 'Muted'}</span>
            </button>
            <Button variant="secondary" size="sm" onClick={loadAll} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={adminLogout}>
              <LogOut className="w-3.5 h-3.5" />
              {t.admin.signOut}
            </Button>
          </div>
        </div>

        {/* Layout: Sidebar + Main Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Desktop Sidebar / Mobile Scroll Tabs */}
          <aside className="lg:col-span-3 lg:sticky lg:top-24">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-2 flex lg:flex-col gap-1 overflow-x-auto">
              {navItems.map((item) => {
                const Icon = item.icon
                const active = activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`shrink-0 lg:w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-blue-50 hover:text-blue-800'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 whitespace-nowrap">
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </span>
                    {item.badge > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          active ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </aside>

          {/* Main Content */}
          <div className="lg:col-span-9 space-y-5 min-w-0">
            {/* TAB 1: OVERVIEW */}
            {!isDeliveryOnly && activeTab === 'overview' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  {[
                    { label: lang === 'te' ? 'మొత్తం ఆర్డర్లు' : 'Total Orders', value: overview?.totalOrders ?? 0 },
                    { label: lang === 'te' ? 'కొత్త ఆర్డర్లు' : 'New Orders', value: overview?.newOrders ?? 0, accent: 'text-sky-700' },
                    { label: lang === 'te' ? 'పెండింగ్' : 'Pending', value: overview?.pendingOrders ?? 0, accent: 'text-amber-700' },
                    { label: lang === 'te' ? 'ప్రింటింగ్‌లో' : 'Printing', value: overview?.printingOrders ?? 0, accent: 'text-orange-700' },
                    { label: lang === 'te' ? 'పూర్తయినవి' : 'Completed', value: overview?.completedOrders ?? 0, accent: 'text-blue-700' },
                    { label: lang === 'te' ? 'రద్దు చేసినవి' : 'Cancelled', value: overview?.cancelledOrders ?? 0, accent: 'text-rose-600' },
                    { label: lang === 'te' ? 'నేటి ఆర్డర్లు' : "Today's Orders", value: overview?.todayOrders ?? 0 },
                    { label: lang === 'te' ? 'మొత్తం ఆదాయం' : 'Total Revenue', value: formatINR(overview?.totalRevenue ?? 0), accent: 'text-blue-700' },
                  ].map((stat, i) => (
                    <motion.div
                      key={stat.label}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.03 }}
                    >
                      <Card padding="p-4">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          {stat.label}
                        </p>
                        <p className={`font-display text-2xl font-extrabold mt-1 ${stat.accent || 'text-slate-900'}`}>
                          {stat.value}
                        </p>
                      </Card>
                    </motion.div>
                  ))}
                </div>

                {overview?.expiringFilesCount > 0 && (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-amber-950">
                    <span className="font-semibold">
                      {overview.expiringFilesCount} document(s) expiring within 24 hours.
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => setActiveTab('documents')}>
                      Manage
                    </Button>
                  </div>
                )}

                <Card>
                  <h2 className="font-display font-bold text-base text-slate-900 mb-3">
                    {lang === 'te' ? 'ఇటీవలి ఆర్డర్ కార్యకలాపం' : 'Recent Order Activity'}
                  </h2>
                  <div className="divide-y divide-slate-100">
                    {(overview?.recentActivity || []).length === 0 ? (
                      <p className="text-sm text-slate-500 py-6 text-center">No orders yet.</p>
                    ) : (
                      overview.recentActivity.map((o) => (
                        <div key={o.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <span className="font-extrabold text-slate-900">{o.order_number}</span>{' '}
                            <span className="text-slate-500">— {o.guest_name}</span>
                            <p className="text-[11px] text-slate-400">
                              {formatDateTime(o.created_at, lang)} • {o.delivery_type}
                            </p>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-bold text-blue-700">
                              {formatINR(o.total_amount)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColorClasses(
                                o.order_status
                              )}`}
                            >
                              {statusLabel(o.order_status)}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              </div>
            )}

            {/* TAB: ORDER HANDOVER VERIFICATION (admin & assigned delivery staff) */}
            {(activeTab === 'handover' || isDeliveryOnly) && <AdminHandoverTab />}

            {/* TAB 2: ORDERS */}
            {activeTab === 'orders' && (
              <Card padding="p-0" className="overflow-hidden">
                <div className="p-4 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                  <div className="relative lg:col-span-2">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Order #, name, phone…"
                      className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="h-9 rounded-xl border border-slate-200 px-2.5 text-xs font-semibold outline-none"
                  >
                    <option value="all">{t.admin.filterAll}</option>
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {statusLabel(st)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    aria-label="From date"
                    className="h-9 rounded-xl border border-slate-200 px-2.5 text-xs outline-none"
                  />
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    aria-label="To date"
                    className="h-9 rounded-xl border border-slate-200 px-2.5 text-xs outline-none"
                  />
                  <select
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    className="h-9 rounded-xl border border-slate-200 px-2.5 text-xs font-semibold outline-none"
                  >
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">Order</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Specs</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orders.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                            {t.admin.empty}
                          </td>
                        </tr>
                      ) : (
                        orders.map((o) => (
                          <tr key={o.id} className="hover:bg-blue-50/30">
                            <td className="px-4 py-3 whitespace-nowrap">
                              <p className="font-extrabold text-slate-900">{o.order_number}</p>
                              <p className="text-[11px] text-slate-400">
                                {formatDateTime(o.created_at, lang)}
                              </p>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <p className="font-semibold text-slate-800">{o.guest_name}</p>
                              <p className="text-[11px] text-slate-500">{o.guest_phone}</p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-slate-800">
                                {o.total_pages} pgs • {o.copies}× • {o.paper_size} •{' '}
                                {o.print_type === 'color' ? 'Colour' : 'B&W'}
                              </p>
                              <p className="text-[11px] text-slate-500 capitalize">
                                {o.delivery_type}
                                {o.pickup_slot ? ` (${o.pickup_slot})` : ''}
                              </p>
                            </td>
                            <td className="px-4 py-3 font-extrabold text-blue-700 whitespace-nowrap">
                              {formatINR(o.total_amount)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <select
                                value={o.order_status}
                                onChange={async (e) => {
                                  try {
                                    await updateOrderStatus({ dbId: o.id, id: o.order_number }, e.target.value)
                                    addToast(`${o.order_number} → ${statusLabel(e.target.value)}`)
                                    loadAll()
                                  } catch (err) {
                                    addToast(err?.message || 'Status transition rejected.', 'error')
                                  }
                                }}
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold outline-none cursor-pointer"
                              >
                                {STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st}>
                                    {statusLabel(st)}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <Button size="sm" variant="outline" onClick={() => setSelectedOrder(o)}>
                                <Eye className="w-3.5 h-3.5" />
                                View
                              </Button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {/* TAB 3: DOCUMENTS */}
            {activeTab === 'documents' && (
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <h2 className="font-display font-bold text-lg text-slate-900">
                    Uploaded Documents & Retention
                  </h2>
                  <Button size="sm" variant="outline" onClick={handlePurgeExpired}>
                    <Trash2 className="w-3.5 h-3.5" />
                    Purge Expired Files
                  </Button>
                </div>

                {documents.length === 0 ? (
                  <p className="text-sm text-slate-500 py-8 text-center">No uploaded files.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-slate-900 truncate">{doc.original_filename}</p>
                            {doc.processed && <Badge tone="emerald">Processed</Badge>}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {doc.page_count} pgs • {(doc.file_size / 1024).toFixed(1)} KB • Expires:{' '}
                            {formatDateTime(doc.expires_at, lang)}
                          </p>
                          {doc.print_orders?.order_number && (
                            <p className="text-[11px] text-blue-700 font-semibold">
                              Order {doc.print_orders.order_number} • {doc.print_orders.copies}× •{' '}
                              {doc.print_orders.paper_size}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button size="sm" variant="secondary" onClick={() => handleDownloadSigned(doc.id)}>
                            <Download className="w-3.5 h-3.5" />
                            Signed PDF
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => handleToggleProcessed(doc)}>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {doc.processed ? 'Unmark' : 'Mark Done'}
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDocument(doc)}
                            className="p-2 rounded-xl border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            aria-label="Delete document"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}

            {/* TAB 4: PICKUP & DELIVERY */}
            {activeTab === 'fulfillment' && (
              <div className="space-y-5">
                <ShopSettingsTab />
                <Card>
                  <h2 className="font-display font-bold text-base text-slate-900 mb-3">
                    Active Delivery & Pickup Orders
                  </h2>
                  <div className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {orders
                      .filter((o) => !['completed', 'cancelled'].includes(o.order_status))
                      .map((o) => (
                        <div key={o.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900">
                              {o.order_number} — {o.guest_name} ({o.delivery_type})
                            </p>
                            <p className="text-xs text-slate-500">
                              {o.delivery_type === 'delivery'
                                ? o.delivery_address || 'Address pending'
                                : `Pickup slot: ${o.pickup_slot || 'ASAP'}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {o.delivery_lat && o.delivery_lng && (
                              <a
                                href={`https://www.openstreetmap.org/directions?to=${o.delivery_lat},${o.delivery_lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold hover:bg-blue-100"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Directions
                              </a>
                            )}
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${getStatusColorClasses(
                                o.order_status
                              )}`}
                            >
                              {statusLabel(o.order_status)}
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                </Card>
              </div>
            )}

            {/* TAB 5: PRICING */}
            {activeTab === 'pricing' && <PricingEditorCard />}

            {/* TAB 5B: PAYMENTS */}
            {activeTab === 'payments' && <AdminPaymentsTab />}

            {/* TAB 6: CUSTOMERS */}
            {activeTab === 'customers' && (
              <Card>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <h2 className="font-display font-bold text-lg text-slate-900">
                    Registered Customers ({customers.length})
                  </h2>
                  <input
                    value={custQuery}
                    onChange={(e) => setCustQuery(e.target.value)}
                    placeholder="Search name, email, phone…"
                    className="h-9 sm:w-64 rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-blue-500"
                  />
                </div>
                <div className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {customers.map((c) => (
                    <div key={c.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{c.full_name || c.email}</span>
                          {c.role === 'admin' && <Badge tone="emerald">Admin</Badge>}
                          {c.is_disabled && <Badge tone="rose">Disabled</Badge>}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {c.email} {c.phone ? `• ${c.phone}` : ''} • {c.orderCount} orders •{' '}
                          {formatINR(c.totalSpent)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button size="sm" variant="outline" onClick={() => handleInspectCustomer(c.id)}>
                          View History
                        </Button>
                        {c.role !== 'admin' && (
                          <Button
                            size="sm"
                            variant={c.is_disabled ? 'secondary' : 'outline'}
                            onClick={() => handleToggleCustomerDisabled(c)}
                          >
                            {c.is_disabled ? 'Enable' : 'Disable'}
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* TAB 7: ANALYTICS */}
            {activeTab === 'analytics' && <AdminChartsTab />}
          </div>
        </div>
      </div>

      {/* ORDER DETAIL MODAL */}
      <AnimatePresence>
        {selectedOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedOrder(null)}
            className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-2xl w-full max-h-[86vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-display text-xl font-extrabold text-slate-900">
                    {selectedOrder.order_number}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedOrder.guest_name} • {selectedOrder.guest_phone}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-2xl">
                <div>
                  <span className="text-slate-400 block">Print Specs</span>
                  <strong>
                    {selectedOrder.total_pages} pgs • {selectedOrder.copies}× •{' '}
                    {selectedOrder.paper_size} • {selectedOrder.print_type}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Fulfillment</span>
                  <strong className="capitalize">{selectedOrder.delivery_type}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Total Amount</span>
                  <strong className="text-blue-700">
                    {formatINR(selectedOrder.total_amount)}
                  </strong>
                </div>
              </div>

              {selectedOrder.delivery_address && (
                <div className="text-xs">
                  <p className="font-bold text-slate-700 mb-1">Delivery Address</p>
                  <p className="text-slate-600">{selectedOrder.delivery_address}</p>
                  {selectedOrder.delivery_lat && selectedOrder.delivery_lng && (
                    <a
                      href={`https://www.openstreetmap.org/directions?to=${selectedOrder.delivery_lat},${selectedOrder.delivery_lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 font-bold mt-1 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Directions on OpenStreetMap
                    </a>
                  )}
                </div>
              )}

              {selectedOrder.print_files?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700">Attached Documents</p>
                  {selectedOrder.print_files.map((f) => (
                    <div key={f.id} className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl text-xs">
                      <span className="truncate font-semibold">{f.original_filename}</span>
                      <Button size="sm" variant="secondary" onClick={() => handleDownloadSigned(f.id)}>
                        <Download className="w-3.5 h-3.5" />
                        Signed URL
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {selectedOrder.order_status_history?.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-slate-700 mb-2">Status History</p>
                  <div className="space-y-1.5 text-xs">
                    {selectedOrder.order_status_history.map((h) => (
                      <div key={h.id} className="flex justify-between text-slate-600">
                        <span>
                          {h.from_status || 'new'} → <strong>{statusLabel(h.to_status)}</strong>
                        </span>
                        <span className="text-slate-400">{formatDateTime(h.created_at, lang)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CUSTOMER DETAIL MODAL */}
      <AnimatePresence>
        {selectedCustomer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedCustomer(null)}
            className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-xl w-full max-h-[82vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-slate-900">
                    {selectedCustomer.customer.full_name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedCustomer.customer.email} • {selectedCustomer.customer.phone}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-700 mb-2">
                  Order History ({selectedCustomer.orders.length})
                </p>
                <div className="space-y-1.5 text-xs">
                  {selectedCustomer.orders.map((o) => (
                    <div key={o.id} className="flex justify-between bg-slate-50 px-3 py-2 rounded-xl">
                      <span className="font-bold">{o.order_number}</span>
                      <span>{statusLabel(o.order_status)}</span>
                      <span className="font-bold text-blue-700">{formatINR(o.total_amount)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-700 mb-2">
                  Saved Addresses ({selectedCustomer.addresses.length})
                </p>
                <div className="space-y-1.5 text-xs">
                  {selectedCustomer.addresses.map((a) => (
                    <div key={a.id} className="bg-slate-50 px-3 py-2 rounded-xl">
                      {a.house_number}, {a.village}, {a.district} {a.pin_code}
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </PageTransition>
  )
}
