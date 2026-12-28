import {
  Ban,
  Download,
  KeyRound,
  LogOut,
  MapPin,
  PackageSearch,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  User,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { PageTransition } from '../components/ui/MotionPrimitives'
import { useApp } from '../context/AppContext'
import { useLanguage } from '../context/LanguageContext'
import { documentsApi, handoverApi } from '../services/api'
import { formatDateTime, formatINR, getStatusColorClasses } from '../utils/format'
import { downloadOrderReceiptPdf } from '../utils/receiptPdf'

export function AccountPage() {
  const { t, lang } = useLanguage()
  const {
    backendLive,
    user,
    registerAccount,
    signIn,
    signOut,
    updateProfile,
    requestPasswordReset,
    orders,
    cancelOrder,
    addresses,
    saveAddress,
    deleteAddress,
    setPrintPreset,
    addToast,
  } = useApp()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const rawNext = searchParams.get('next') || ''
  // Allow only safe internal relative routes (prevents open-redirect attacks)
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null

  const [tab, setTab] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [revealedOtps, setRevealedOtps] = useState({})

  const handleRevealOtp = async (order) => {
    try {
      const res = await handoverApi.getMyOtp(order.dbId || order.id)
      setRevealedOtps((prev) => ({ ...prev, [order.id]: res }))
      if (res.otp) {
        addToast(`OTP ready for ${res.orderNumber}`)
      } else if (res.consumed) {
        addToast('Handover already completed.', 'info')
      } else if (res.expired) {
        addToast('OTP has expired. Ask staff to regenerate it.', 'error')
      }
    } catch (err) {
      addToast(err?.message || 'OTP is available only after verified payment.', 'error')
    }
  }

  // Profile edit state
  const [profileName, setProfileName] = useState(user?.name || '')
  const [profilePhone, setProfilePhone] = useState(user?.phone || '')

  // Address form state
  const [showAddrForm, setShowAddrForm] = useState(false)
  const [addrForm, setAddrForm] = useState({
    houseNumber: '',
    village: '',
    district: '',
    landmark: '',
  })

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!email.trim()) return
    setBusy(true)
    try {
      if (tab === 'forgot') {
        await requestPasswordReset(email.trim())
        setResetSent(true)
        addToast(
          lang === 'te'
            ? 'పాస్‌వర్డ్ రీసెట్ లింక్ పంపబడింది.'
            : 'If that email exists, a password reset link has been sent.'
        )
      } else if (tab === 'register') {
        const res = await registerAccount({
          name,
          email,
          phone,
          password,
          preferredLanguage: lang,
        })
        if (res.needsEmailVerification) {
          addToast(
            lang === 'te'
              ? 'దయచేసి మీ ఇమెయిల్‌ను ధృవీకరించి సైన్ ఇన్ చేయండి.'
              : 'Account created! Please verify your email before signing in.'
          )
          setTab('login')
        } else {
          setProfileName(res.user?.name || name)
          setProfilePhone(res.user?.phone || phone)
          addToast(`${t.account.welcome}, ${res.user?.name}!`)
          if (safeNext) navigate(safeNext)
        }
      } else {
        const profile = await signIn({ name, email, phone, password })
        setProfileName(profile.name)
        setProfilePhone(profile.phone || '')
        addToast(`${t.account.welcome}, ${profile.name}!`)
        if (safeNext) navigate(safeNext)
      }
    } catch (err) {
      addToast(err?.message || 'Authentication failed.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    try {
      const updated = await updateProfile({
        name: profileName.trim(),
        phone: profilePhone.trim(),
        preferredLanguage: lang,
      })
      addToast(`${updated.name} — ${lang === 'te' ? 'ప్రొఫైల్ సేవ్ అయింది' : 'Profile saved'}`)
    } catch (err) {
      addToast(err?.message || 'Could not update profile.', 'error')
    }
  }

  const handleAddAddress = async (e) => {
    e.preventDefault()
    if (!addrForm.houseNumber.trim() || !addrForm.village.trim() || !addrForm.district.trim()) {
      return
    }
    try {
      await saveAddress(addrForm)
      setAddrForm({ houseNumber: '', village: '', district: '', landmark: '' })
      setShowAddrForm(false)
      addToast(lang === 'te' ? 'చిరునామా సేవ్ చేయబడింది.' : 'Address saved.')
    } catch (err) {
      addToast(err?.message || 'Could not save address.', 'error')
    }
  }

  const handleCancelOrder = async (order) => {
    try {
      await cancelOrder(order)
      addToast(`${order.id} — ${t.track.statuses.cancelled}`, 'info')
    } catch (err) {
      addToast(err?.message || 'Could not cancel order.', 'error')
    }
  }

  const handleDownloadFile = async (fileId) => {
    try {
      const data = await documentsApi.getSignedUrl(fileId)
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
      }
    } catch (err) {
      addToast(err?.message || 'Could not open secure download link.', 'error')
    }
  }

  const handleReorder = (order) => {
    setPrintPreset({
      colorMode: order.colorMode,
      paperSize: order.paperSize,
      printSide: order.printSide,
      orientation: order.orientation || 'portrait',
      copies: order.copies,
      binding: order.binding,
      fulfillment: order.fulfillment,
      deliveryZone: order.deliveryZone || 'near',
    })
    navigate('/print')
  }

  if (!user) {
    return (
      <PageTransition className="py-12 sm:py-18 px-4 bg-slate-50/50 min-h-[calc(100vh-4rem)]">
        <div className="max-w-md mx-auto">
          <div className="text-center mb-7">
            <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center mx-auto mb-3 shadow-md shadow-blue-600/20">
              <User className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
              {t.account.title}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">{t.account.subtitle}</p>
          </div>

          <Card className="p-6">
            {safeNext && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-800 text-center">
                {safeNext.startsWith('/track')
                  ? lang === 'te'
                    ? 'మీ ఆర్డర్‌ను ట్రాక్ చేయడానికి దయచేసి సైన్ ఇన్ లేదా సైన్ అప్ చేయండి.'
                    : 'Please sign in or create an account to track your order.'
                  : safeNext.startsWith('/location')
                    ? lang === 'te'
                      ? 'చిరునామాను సేవ్ చేయడానికి దయచేసి సైన్ ఇన్ లేదా సైన్ అప్ చేయండి.'
                      : 'Please sign in or create an account to save your address.'
                    : lang === 'te'
                      ? 'ప్రింటింగ్ ప్రారంభించడానికి దయచేసి సైన్ ఇన్ లేదా సైన్ అప్ చేయండి.'
                      : 'Please sign in or create an account to start printing.'}
              </div>
            )}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 mb-5">
              {['login', 'register'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setTab(mode)
                    setResetSent(false)
                  }}
                  className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    tab === mode
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode === 'login' ? t.account.loginTab : t.account.registerTab}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t.account.name}
                  </label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Suresh Rao"
                    className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-500 outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t.account.email}
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>

              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t.account.phone}
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98480 00000"
                    className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-500 outline-none"
                  />
                </div>
              )}

              {tab !== 'forgot' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t.account.password}
                  </label>
                  <input
                    required
                    type="password"
                    minLength={tab === 'register' ? 6 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-500 outline-none"
                  />
                </div>
              )}

              {tab === 'forgot' && resetSent && (
                <p className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
                  {lang === 'te'
                    ? 'మీ ఇన్‌బాక్స్‌ను తనిఖీ చేయండి.'
                    : 'Check your email inbox for the reset link.'}
                </p>
              )}

              <Button type="submit" size="lg" className="w-full" disabled={busy}>
                {tab === 'forgot' ? (
                  <>
                    <KeyRound className="w-4 h-4" />
                    {lang === 'te' ? 'రీసెట్ లింక్ పంపండి' : 'Send Reset Link'}
                  </>
                ) : tab === 'login' ? (
                  t.account.signInBtn
                ) : (
                  t.account.registerBtn
                )}
              </Button>

              <div className="text-center">
                {tab === 'login' ? (
                  <button
                    type="button"
                    onClick={() => setTab('forgot')}
                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    {lang === 'te' ? 'పాస్‌వర్డ్ మర్చిపోయారా?' : 'Forgot password?'}
                  </button>
                ) : tab === 'forgot' ? (
                  <button
                    type="button"
                    onClick={() => setTab('login')}
                    className="text-xs font-semibold text-slate-600 hover:underline cursor-pointer"
                  >
                    {t.print.backBtn}
                  </button>
                ) : null}
              </div>
            </form>

            <div className="mt-5 rounded-xl bg-blue-50 border border-blue-200/70 p-3 text-[11px] text-blue-900 flex items-start gap-2">
              <Shield className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>
                {backendLive
                  ? lang === 'te'
                    ? 'సురక్షిత Supabase Authentication కనెక్ట్ చేయబడింది.'
                    : 'Connected securely to Supabase Authentication.'
                  : t.account.demoNote}
              </span>
            </div>
          </Card>
        </div>
      </PageTransition>
    )
  }

  const totalSpent = orders.reduce((sum, o) => sum + (Number(o.pricing?.total) || 0), 0)
  const activeCount = orders.filter(
    (o) => o.status !== 'completed' && o.status !== 'cancelled'
  ).length

  return (
    <PageTransition className="py-10 sm:py-14 bg-slate-50/50 min-h-[calc(100vh-4rem)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                {t.account.welcome}
              </p>
              <Badge tone={backendLive ? 'emerald' : 'amber'}>
                {backendLive ? 'Supabase Live' : 'Local Preview'}
              </Badge>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
              {user.name}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">{user.email}</p>
          </div>
          <div className="flex items-center gap-2.5">
            <Link to="/print">
              <Button size="sm">
                <Printer className="w-4 h-4" />
                {t.nav.print}
              </Button>
            </Link>
            <Button variant="outline" size="sm" onClick={signOut}>
              <LogOut className="w-4 h-4" />
              {t.nav.logout}
            </Button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          {[
            { label: t.account.totalOrders, value: orders.length },
            { label: t.account.activeOrders, value: activeCount },
            { label: t.account.totalSpent, value: formatINR(totalSpent) },
          ].map((kpi) => (
            <Card key={kpi.label} padding="p-4 sm:p-5">
              <p className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wide">
                {kpi.label}
              </p>
              <p className="font-display text-xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                {kpi.value}
              </p>
            </Card>
          ))}
        </div>

        {/* Profile & Saved Addresses */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Card>
            <h2 className="font-display font-bold text-base text-slate-900 mb-3">
              {lang === 'te' ? 'ప్రొఫైల్ వివరాలు' : 'Profile Details'}
            </h2>
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder={t.account.name}
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 outline-none"
              />
              <input
                type="tel"
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                placeholder={t.account.phone}
                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 outline-none"
              />
              <Button type="submit" size="sm" variant="secondary">
                <Save className="w-3.5 h-3.5" />
                {lang === 'te' ? 'ప్రొఫైల్ సేవ్ చేయండి' : 'Save Profile'}
              </Button>
            </form>
          </Card>

          <Card>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-blue-600" />
                {lang === 'te' ? 'సేవ్ చేసిన చిరునామాలు' : 'Saved Addresses'}
              </h2>
              <Button size="sm" variant="outline" onClick={() => setShowAddrForm((v) => !v)}>
                <Plus className="w-3.5 h-3.5" />
                {lang === 'te' ? 'జోడించు' : 'Add'}
              </Button>
            </div>

            {showAddrForm && (
              <form onSubmit={handleAddAddress} className="space-y-2 mb-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder={lang === 'te' ? 'ఇంటి నంబర్' : 'House / Flat No'}
                    value={addrForm.houseNumber}
                    onChange={(e) => setAddrForm({ ...addrForm, houseNumber: e.target.value })}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none"
                  />
                  <input
                    required
                    placeholder={lang === 'te' ? 'గ్రామం / ప్రాంతం' : 'Village / Area'}
                    value={addrForm.village}
                    onChange={(e) => setAddrForm({ ...addrForm, village: e.target.value })}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder={lang === 'te' ? 'జిల్లా' : 'District'}
                    value={addrForm.district}
                    onChange={(e) => setAddrForm({ ...addrForm, district: e.target.value })}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none"
                  />
                  <input
                    placeholder={lang === 'te' ? 'ల్యాండ్‌మార్క్' : 'Landmark'}
                    value={addrForm.landmark}
                    onChange={(e) => setAddrForm({ ...addrForm, landmark: e.target.value })}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none"
                  />
                </div>
                <Button type="submit" size="sm">
                  <Save className="w-3.5 h-3.5" />
                  {lang === 'te' ? 'సేవ్' : 'Save Address'}
                </Button>
              </form>
            )}

            {addresses.length === 0 ? (
              <p className="text-xs text-slate-500">
                {lang === 'te' ? 'ఇంకా చిరునామాలు సేవ్ చేయబడలేదు.' : 'No saved addresses yet.'}
              </p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="flex items-start justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {addr.house_number}, {addr.village}
                      </p>
                      <p className="text-slate-500">
                        {addr.district}
                        {addr.landmark ? ` • ${addr.landmark}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteAddress(addr.id)}
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                      aria-label="Delete address"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Order History */}
        <Card>
          <h2 className="font-display font-bold text-lg text-slate-900 mb-4">
            {t.account.historyTitle}
          </h2>

          {orders.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-sm text-slate-500 mb-4">{t.account.noOrders}</p>
              <Link to="/print">
                <Button>{t.account.startPrint}</Button>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {orders.map((order) => {
                const canCancel = ['received', 'reviewing', 'printing'].includes(order.status)
                return (
                  <div
                    key={order.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-extrabold text-sm text-slate-900">
                          {order.id}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusColorClasses(
                            order.status
                          )}`}
                        >
                          {t.track.statuses[order.status]}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-700 mt-1 truncate">
                        {order.fileName} • {order.selectedPages?.length || order.totalPages} pgs •{' '}
                        {order.copies}× • {order.paperSize}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {formatDateTime(order.createdAt, lang)}
                      </p>
                      {revealedOtps[order.id]?.otp && (
                        <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-blue-900">
                          <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                          <span>OTP:</span>
                          <span className="tracking-[0.2em] font-extrabold text-sm">
                            {revealedOtps[order.id].otp}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className="font-display font-extrabold text-base text-blue-700 mr-1">
                        {formatINR(order.pricing?.total)}
                      </span>
                      {backendLive && order.paymentStatus === 'paid' && order.handoverStatus !== 'received_by_customer' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleRevealOtp(order)}
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          {lang === 'te' ? 'OTP చూడండి' : 'View OTP'}
                        </Button>
                      )}
                      {backendLive && order.files?.[0]?.id && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownloadFile(order.files[0].id)}
                          title="Secure signed download"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      {canCancel && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleCancelOrder(order)}
                          className="text-rose-600 hover:border-rose-300"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          {lang === 'te' ? 'రద్దు' : 'Cancel'}
                        </Button>
                      )}
                      <Button variant="outline" size="sm" onClick={() => handleReorder(order)}>
                        <RotateCcw className="w-3.5 h-3.5" />
                        {t.account.reorder}
                      </Button>
                      <Link to={`/checkout/${encodeURIComponent(order.id)}`}>
                        <Button variant="outline" size="sm">
                          {order.paymentStatus === 'paid'
                            ? lang === 'te'
                              ? 'వివరాలు'
                              : 'Receipt'
                            : lang === 'te'
                              ? 'చెల్లించండి'
                              : 'Checkout'}
                        </Button>
                      </Link>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => downloadOrderReceiptPdf(order)}
                        title="Download PDF Receipt"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </Button>
                      <Link to={`/track?id=${encodeURIComponent(order.id)}`}>
                        <Button variant="secondary" size="sm">
                          <PackageSearch className="w-3.5 h-3.5" />
                          {t.account.viewTrack}
                        </Button>
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      </div>
    </PageTransition>
  )
}
