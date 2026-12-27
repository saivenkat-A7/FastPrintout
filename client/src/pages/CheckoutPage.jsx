import { motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  KeyRound,
  Lock,
  MapPin,
  PackageSearch,
  ReceiptText,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { PageTransition } from '../components/ui/MotionPrimitives'
import { useApp } from '../context/AppContext'
import { useLanguage } from '../context/LanguageContext'
import { normalizeDbOrder, ordersApi, paymentsApi } from '../services/api'
import { formatINR } from '../utils/format'
import { downloadOrderReceiptPdf } from '../utils/receiptPdf'

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true)
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

export function CheckoutPage() {
  const { orderId } = useParams()
  const { lang, t } = useLanguage()
  const { orders, backendLive, addToast } = useApp()

  const [order, setOrder] = useState(() =>
    orders.find((o) => o.id.toLowerCase() === String(orderId || '').toLowerCase()) || null
  )
  const [payConfig, setPayConfig] = useState({
    razorpayConfigured: false,
    mode: 'test',
    supportedMethods: ['pay_at_shop', 'cash_on_delivery'],
    codEnabled: true,
    payAtShopEnabled: true,
    estimatedPrepMinutes: 25,
  })
  const [selectedMethod, setSelectedMethod] = useState('pay_at_shop')
  const [paymentRecord, setPaymentRecord] = useState(null)
  const [handoverOtp, setHandoverOtp] = useState(null)
  const [handoverExpiresAt, setHandoverExpiresAt] = useState(null)
  const [paymentState, setPaymentState] = useState('idle') // idle | processing | verified | pending_offline | failed
  const [message, setMessage] = useState('')

  const copyText = async (val, label) => {
    try {
      await navigator.clipboard.writeText(String(val))
      addToast(`${label} copied!`)
    } catch {
      addToast(`Copy manually: ${val}`, 'info')
    }
  }

  useEffect(() => {
    paymentsApi
      .getConfig()
      .then((cfg) => {
        if (cfg) {
          setPayConfig(cfg)
          if (cfg.razorpayConfigured) setSelectedMethod('razorpay')
          else if (cfg.payAtShopEnabled) setSelectedMethod('pay_at_shop')
          else if (cfg.codEnabled) setSelectedMethod('cash_on_delivery')
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!orderId) return
    const local = orders.find((o) => o.id.toLowerCase() === orderId.toLowerCase())
    if (local) {
      setOrder(local)
      if (local.paymentStatus === 'paid') setPaymentState('verified')
    }
    if (backendLive) {
      ordersApi
        .getById(orderId)
        .then((res) => {
          if (res?.order) {
            const norm = normalizeDbOrder(res.order)
            setOrder(norm)
            if (norm.paymentStatus === 'paid') setPaymentState('verified')
          }
        })
        .catch(() => {})
      paymentsApi
        .getForOrder(orderId)
        .then((res) => {
          const latest = res?.payments?.[0]
          if (latest) {
            setPaymentRecord(latest)
            if (latest.payment_status === 'paid') setPaymentState('verified')
          }
        })
        .catch(() => {})
    }
  }, [orderId, backendLive, orders])

  if (!order) {
    return (
      <PageTransition className="py-16 px-4 text-center">
        <Card className="max-w-md mx-auto p-8 space-y-4">
          <h1 className="font-display text-xl font-extrabold text-slate-900">
            {lang === 'te' ? 'ఆర్డర్ కనుగొనబడలేదు' : 'Order Not Found'}
          </h1>
          <Link to="/print">
            <Button>{t.nav.print}</Button>
          </Link>
        </Card>
      </PageTransition>
    )
  }

  const handlePayWithRazorpay = async () => {
    if (!backendLive || !payConfig.razorpayConfigured) {
      setMessage(
        lang === 'te'
          ? 'Razorpay టెస్ట్ గేట్‌వే ఇంకా కాన్ఫిగర్ చేయబడలేదు. server/.env లో టెస్ట్ కీలను జోడించండి.'
          : 'Razorpay test gateway is not configured yet. Add test credentials to server/.env.'
      )
      return
    }

    setPaymentState('processing')
    setMessage('')

    const loaded = await loadRazorpayScript()
    if (!loaded) {
      setPaymentState('failed')
      setMessage('Could not load Razorpay Checkout script. Check your internet connection.')
      return
    }

    try {
      const rzpOrder = await paymentsApi.createOrder(order.dbId || order.id, `chk-${order.id}`)
      const options = {
        key: rzpOrder.keyId,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        name: 'FastPrintout',
        description: `Print Order ${rzpOrder.orderNumber}`,
        order_id: rzpOrder.razorpayOrderId,
        prefill: {
          name: order.customerName || '',
          contact: order.customerPhone || '',
        },
        theme: { color: '#2563eb' },
        handler: async (response) => {
          try {
            // ONLY backend HMAC-SHA256 verification can mark an order PAID
            const verifyRes = await paymentsApi.verify({
              orderId: order.dbId || order.id,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            })
            if (verifyRes?.verified) {
              setPaymentRecord(verifyRes.payment)
              if (verifyRes.otp) setHandoverOtp(verifyRes.otp)
              if (verifyRes.otpExpiresAt) setHandoverExpiresAt(verifyRes.otpExpiresAt)
              setOrder((prev) => ({
                ...prev,
                id: verifyRes.orderNumber || prev.id,
                paymentStatus: 'paid',
              }))
              setPaymentState('verified')
              addToast(
                lang === 'te' ? 'చెల్లింపు ధృవీకరించబడింది!' : 'Payment verified successfully!'
              )
            } else {
              setPaymentState('failed')
              setMessage(verifyRes?.error || 'Payment verification failed.')
            }
          } catch (err) {
            setPaymentState('failed')
            setMessage(err?.message || 'Payment verification failed.')
          }
        },
        modal: {
          ondismiss: () => {
            paymentsApi
              .recordFailure({
                orderId: order.dbId || order.id,
                razorpayOrderId: rzpOrder.razorpayOrderId,
                reason: 'customer_cancelled',
              })
              .catch(() => {})
            setPaymentState('failed')
            setMessage(
              lang === 'te' ? 'చెల్లింపు రద్దు చేయబడింది.' : 'Payment was cancelled before completion.'
            )
          },
        },
      }
      const rzp = new window.Razorpay(options)
      rzp.on('payment.failed', (resp) => {
        paymentsApi
          .recordFailure({
            orderId: order.dbId || order.id,
            razorpayOrderId: rzpOrder.razorpayOrderId,
            reason: resp?.error?.description || 'gateway_failed',
          })
          .catch(() => {})
        setPaymentState('failed')
        setMessage(resp?.error?.description || 'Payment failed. Please retry or choose another method.')
      })
      rzp.open()
    } catch (err) {
      setPaymentState('failed')
      setMessage(err?.message || 'Could not initialize payment.')
    }
  }

  const handleConfirmOffline = async () => {
    setPaymentState('processing')
    setMessage('')
    try {
      if (backendLive) {
        await paymentsApi.markOffline(order.dbId || order.id, selectedMethod)
      }
      setPaymentRecord({
        payment_method: selectedMethod,
        payment_status: 'pending',
        payment_reference: 'PAY-LATER',
      })
      setPaymentState('pending_offline')
      addToast(
        lang === 'te'
          ? 'ఆర్డర్ నిర్ధారించబడింది (చెల్లింపు పెండింగ్).'
          : 'Order confirmed — payment due upon pickup/delivery.'
      )
    } catch (err) {
      setPaymentState('failed')
      setMessage(err?.message || 'Could not confirm offline method.')
    }
  }

  const p = order.pricing || {}

  return (
    <PageTransition className="py-8 sm:py-12 pb-28 md:pb-14 bg-slate-50/50 min-h-[calc(100vh-4rem)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone={payConfig.razorpayConfigured ? 'emerald' : 'amber'} className="mb-2">
              <Lock className="w-3.5 h-3.5" />
              {payConfig.razorpayConfigured
                ? `Razorpay ${payConfig.mode.toUpperCase()} Mode`
                : lang === 'te'
                  ? 'గేట్‌వే టెస్ట్ కీలు అవసరం'
                  : 'Test Gateway Setup Pending'}
            </Badge>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              {lang === 'te' ? 'చెక్అవుట్ & చెల్లింపు' : 'Checkout & Payment'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {t.track.details.orderId}: <strong className="text-blue-700">{order.id}</strong>
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-full">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {lang === 'te' ? 'అంచనా తయారీ సమయం:' : 'Est. Prep:'} ~{payConfig.estimatedPrepMinutes} min
            </span>
          </div>
        </div>

        {/* Verified / Offline Confirmation Card */}
        {(paymentState === 'verified' || paymentState === 'pending_offline') && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="rounded-3xl bg-white border-2 border-blue-500 p-6 sm:p-7 space-y-5 shadow-xl shadow-blue-600/12"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                  className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0"
                >
                  <CheckCircle2 className="w-7 h-7" />
                </motion.div>
                <div>
                  <h2 className="font-display font-extrabold text-lg sm:text-xl text-slate-900">
                    {paymentState === 'verified'
                      ? lang === 'te'
                        ? 'FastPrintout – చెల్లింపు విజయవంతమైంది!'
                        : 'FastPrintout – Payment Successful!'
                      : lang === 'te'
                        ? 'ఆర్డర్ నిర్ధారించబడింది (చెల్లింపు పెండింగ్)'
                        : 'Order Confirmed (Payment Pending)'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                    {order.id}
                    {paymentRecord?.razorpay_payment_id
                      ? ` • Ref: ${paymentRecord.razorpay_payment_id}`
                      : ''}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2.5 shrink-0">
                <Button variant="outline" onClick={() => downloadOrderReceiptPdf(order, paymentRecord)}>
                  <Download className="w-4 h-4" />
                  {lang === 'te' ? 'PDF రసీదు' : 'PDF Receipt'}
                </Button>
                <Link to={`/track?id=${encodeURIComponent(order.id)}`}>
                  <Button>
                    <PackageSearch className="w-4 h-4" />
                    {lang === 'te' ? 'నా ఆర్డర్ ట్రాక్ చేయండి' : 'Track My Order'}
                  </Button>
                </Link>
              </div>
            </div>

            {/* Order ID + 6-Digit Handover OTP Display (only after verified payment) */}
            {paymentState === 'verified' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Order ID
                    </p>
                    <p className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 tracking-wide mt-0.5">
                      {order.id}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => copyText(order.id, 'Order ID')}>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </Button>
                </div>

                {handoverOtp && (
                  <div className="rounded-2xl bg-blue-50 border-2 border-blue-300 p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1">
                        <KeyRound className="w-3.5 h-3.5" />
                        Your Handover OTP
                      </p>
                      <p className="font-display text-2xl sm:text-3xl font-extrabold text-blue-900 tracking-[0.22em] mt-0.5">
                        {handoverOtp}
                      </p>
                    </div>
                    <Button size="sm" onClick={() => copyText(handoverOtp, 'OTP')}>
                      <Copy className="w-3.5 h-3.5" />
                      Copy OTP
                    </Button>
                  </div>
                )}

                <p className="sm:col-span-2 text-xs text-blue-900/90 bg-blue-50/70 border border-blue-200 rounded-xl px-3.5 py-2.5">
                  Keep your OTP safe. Share it only with authorized FastPrintout staff when
                  receiving your printed documents.
                  {handoverExpiresAt
                    ? ` Valid until ${new Date(handoverExpiresAt).toLocaleString('en-IN')}.`
                    : ''}
                </p>
              </div>
            )}
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Order Specs + Payment Methods */}
          <div className="lg:col-span-7 space-y-5">
            <Card>
              <h2 className="font-display font-bold text-base text-slate-900 mb-3 flex items-center gap-2">
                <ReceiptText className="w-4 h-4 text-blue-600" />
                {lang === 'te' ? 'ప్రింట్ ఆర్డర్ వివరాలు' : 'Order Details'}
              </h2>
              <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
                <div>
                  <p className="text-slate-400 text-[11px] font-bold uppercase">Document</p>
                  <p className="font-bold text-slate-900 truncate">{order.fileName}</p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-bold uppercase">Pages / Copies</p>
                  <p className="font-semibold text-slate-800">
                    {order.selectedPages?.length || order.totalPages} pgs × {order.copies}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-bold uppercase">Mode / Paper</p>
                  <p className="font-semibold text-slate-800">
                    {order.colorMode === 'color' ? t.print.color : t.print.bw} • {order.paperSize}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-bold uppercase">Sides</p>
                  <p className="font-semibold text-slate-800">
                    {order.printSide === 'double' ? t.print.doubleSide : t.print.singleSide}
                  </p>
                </div>
                <div className="col-span-2 pt-2 border-t border-slate-100 flex items-start gap-2">
                  {order.fulfillment === 'delivery' ? (
                    <Truck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  ) : (
                    <Store className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-bold text-slate-900">
                      {order.fulfillment === 'delivery' ? t.print.delivery : t.print.pickup}
                    </p>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3 shrink-0" />
                      {order.fulfillment === 'delivery'
                        ? order.address
                        : `Slot: ${order.pickupSlot || 'ASAP (15-30 min)'}`}
                    </p>
                  </div>
                </div>
              </div>
            </Card>

            {/* Payment Method Selector */}
            {paymentState !== 'verified' && (
              <Card className="space-y-4">
                <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-blue-600" />
                  {lang === 'te' ? 'చెల్లింపు విధానం' : 'Select Payment Method'}
                </h2>

                {!payConfig.razorpayConfigured && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'te'
                        ? 'ఆన్‌లైన్ Razorpay టెస్ట్ గేట్‌వే ఇంకా కాన్ఫిగర్ కాలేదు. server/.env లో టెస్ట్ కీలను జోడించండి. ప్రస్తుతానికి అందుబాటులో ఉన్న ఆఫ్‌లైన్ విధానాన్ని ఎంచుకోవచ్చు.'
                        : 'Razorpay online test gateway is not configured yet (add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in server/.env). Online payments remain disabled until verified test keys are added.'}
                    </span>
                  </div>
                )}

                <div className="space-y-2.5">
                  {payConfig.razorpayConfigured && (
                    <button
                      type="button"
                      onClick={() => setSelectedMethod('razorpay')}
                      className={`w-full text-left p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                        selectedMethod === 'razorpay'
                          ? 'border-blue-600 bg-blue-50/60'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <p className="text-sm font-bold text-slate-900">
                        Razorpay Online (UPI, Card, Net Banking)
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Test mode • HMAC-SHA256 verified server-side
                      </p>
                    </button>
                  )}

                  {payConfig.payAtShopEnabled && order.fulfillment === 'pickup' && (
                    <button
                      type="button"
                      onClick={() => setSelectedMethod('pay_at_shop')}
                      className={`w-full text-left p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                        selectedMethod === 'pay_at_shop'
                          ? 'border-blue-600 bg-blue-50/60'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <p className="text-sm font-bold text-slate-900">
                        {lang === 'te' ? 'షాప్ వద్ద చెల్లించండి' : 'Pay at Shop Counter'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {lang === 'te' ? 'పికప్ సమయంలో నగదు లేదా UPI' : 'Cash or UPI when collecting prints'}
                      </p>
                    </button>
                  )}

                  {payConfig.codEnabled && order.fulfillment === 'delivery' && (
                    <button
                      type="button"
                      onClick={() => setSelectedMethod('cash_on_delivery')}
                      className={`w-full text-left p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                        selectedMethod === 'cash_on_delivery'
                          ? 'border-blue-600 bg-blue-50/60'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <p className="text-sm font-bold text-slate-900">
                        {lang === 'te' ? 'క్యాష్ ఆన్ డెలివరీ' : 'Cash on Delivery'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {lang === 'te' ? 'డెలివరీ సమయంలో చెల్లించండి' : 'Pay at your doorstep upon delivery'}
                      </p>
                    </button>
                  )}
                </div>

                {message && (
                  <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {message}
                  </p>
                )}

                <Button
                  size="lg"
                  className="w-full min-h-[48px]"
                  disabled={paymentState === 'processing'}
                  onClick={
                    selectedMethod === 'razorpay' ? handlePayWithRazorpay : handleConfirmOffline
                  }
                >
                  <ShieldCheck className="w-4 h-4" />
                  {selectedMethod === 'razorpay'
                    ? `${lang === 'te' ? 'సురక్షితంగా చెల్లించండి' : 'Pay Securely'} ${formatINR(p.total)}`
                    : `${lang === 'te' ? 'ఆర్డర్ నిర్ధారించండి' : 'Confirm Order'} (${formatINR(p.total)})`}
                </Button>
              </Card>
            )}
          </div>

          {/* Right: Price Breakdown */}
          <div className="lg:col-span-5">
            <Card className="border-blue-200/80 space-y-3">
              <h2 className="font-display font-bold text-base text-slate-900">
                {lang === 'te' ? 'ధర విభజన' : 'Price Breakdown'}
              </h2>
              <div className="space-y-2 text-sm border-b border-slate-100 pb-3">
                <div className="flex justify-between text-slate-600">
                  <span>{t.print.printingCost}</span>
                  <span className="font-semibold text-slate-900">{formatINR(p.printingCost)}</span>
                </div>
                {Number(p.duplexSavings || 0) > 0 && (
                  <div className="flex justify-between text-blue-700 text-xs font-semibold">
                    <span>{t.print.duplexDiscount}</span>
                    <span>− {formatINR(p.duplexSavings)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>{t.print.bindingCost}</span>
                  <span className="font-semibold text-slate-900">{formatINR(p.bindingCost)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{t.print.deliveryFee}</span>
                  <span className="font-semibold text-slate-900">
                    {Number(p.deliveryFee || 0) === 0 ? t.pricing.free : formatINR(p.deliveryFee)}
                  </span>
                </div>
              </div>
              <div className="flex items-baseline justify-between pt-1">
                <span className="font-bold text-slate-900">{t.print.total}</span>
                <span className="font-display text-3xl font-extrabold text-blue-700">
                  {formatINR(p.total)}
                </span>
              </div>

              <Button
                variant="outline"
                size="md"
                className="w-full mt-2"
                onClick={() => downloadOrderReceiptPdf(order, paymentRecord)}
              >
                <Download className="w-4 h-4" />
                {lang === 'te' ? 'డిజిటల్ PDF రసీదు డౌన్‌లోడ్' : 'Download PDF Receipt'}
              </Button>
            </Card>
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
