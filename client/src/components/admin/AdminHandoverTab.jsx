import { motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../../context/AppContext'
import { useLanguage } from '../../context/LanguageContext'
import { handoverApi } from '../../services/api'
import { formatDateTime, formatINR } from '../../utils/format'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

const HANDOVER_LABELS = {
  awaiting_customer: 'Awaiting Customer',
  otp_verified: 'OTP Verified',
  received_by_customer: 'Received by Customer',
}

export function AdminHandoverTab() {
  const { lang } = useLanguage()
  const { user, addToast } = useApp()
  const isAdmin = user?.role === 'admin'

  const [queryId, setQueryId] = useState('')
  const [assigned, setAssigned] = useState([])
  const [lookupResult, setLookupResult] = useState(null)
  const [history, setHistory] = useState([])
  const [otpInput, setOtpInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const loadAssigned = useCallback(async () => {
    try {
      const res = await handoverApi.getAssigned()
      setAssigned(res.orders || [])
    } catch {
      // silent refresh
    }
  }, [])

  useEffect(() => {
    loadAssigned()
  }, [loadAssigned])

  const searchOrder = async (targetId) => {
    const id = String(targetId ?? queryId).trim().toUpperCase()
    if (!id) return
    setQueryId(id)
    setErrorMsg('')
    setSuccessMsg('')
    setOtpInput('')
    setBusy(true)
    try {
      const res = await handoverApi.lookup(id)
      setLookupResult(res.order)
      setHistory(res.history || [])
    } catch (err) {
      setLookupResult(null)
      setHistory([])
      setErrorMsg(err?.message || 'Order not found.')
    } finally {
      setBusy(false)
    }
  }

  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    if (!lookupResult) return
    if (!/^\d{6}$/.test(otpInput.trim())) {
      setErrorMsg('Please enter the exact 6-digit numeric OTP.')
      return
    }
    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')
    try {
      const res = await handoverApi.verify(lookupResult.id, otpInput.trim())
      setSuccessMsg(
        `Handover Verified! ${res.orderNumber} is now marked Received by Customer.`
      )
      setOtpInput('')
      addToast(`${res.orderNumber} — Received by Customer`)
      await searchOrder(lookupResult.orderNumber)
      await loadAssigned()
    } catch (err) {
      setErrorMsg(err?.message || 'OTP verification failed.')
      await searchOrder(lookupResult.orderNumber).catch(() => {})
    } finally {
      setBusy(false)
    }
  }

  const handleRegenerate = async () => {
    if (!lookupResult) return
    setBusy(true)
    setErrorMsg('')
    try {
      const res = await handoverApi.regenerate(lookupResult.id)
      addToast(res.message || 'New OTP issued for the customer.', 'info')
      await searchOrder(lookupResult.orderNumber)
    } catch (err) {
      setErrorMsg(err?.message || 'Could not regenerate OTP.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">
                Order Handover Verification
              </h2>
              <p className="text-xs text-slate-500">
                Verify customer Order ID + 6-digit single-use OTP before handing over prints.
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={loadAssigned}>
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Queue
          </Button>
        </div>

        {/* Step 1: Search Order ID */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            searchOrder()
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryId}
              onChange={(e) => setQueryId(e.target.value.toUpperCase())}
              placeholder="Enter Order ID (e.g. FP202612270001)"
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 text-sm font-bold uppercase outline-none"
            />
          </div>
          <Button type="submit" disabled={busy || !queryId.trim()} className="h-11 px-6">
            <Search className="w-4 h-4" />
            Find Order
          </Button>
        </form>

        {/* Active Pickup / Delivery Quick Queue */}
        {assigned.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {assigned.slice(0, 8).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => searchOrder(o.orderNumber)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  lookupResult?.id === o.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                }`}
              >
                {o.orderNumber} • {o.handoverType === 'delivery' ? 'Delivery' : 'Pickup'}
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Error / Success Alerts */}
      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-2xl bg-blue-50 border-2 border-blue-500 px-4 py-3.5 text-sm font-bold text-blue-900 flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0" />
          <span>{successMsg}</span>
        </motion.div>
      )}

      {/* Step 2 & 3: Order Inspection + OTP Verification Form */}
      {lookupResult && (
        <Card className="space-y-5 border-blue-200">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <p className="text-xs font-bold uppercase text-slate-400">Order ID</p>
              <h3 className="font-display text-2xl font-extrabold text-slate-900">
                {lookupResult.orderNumber}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {lookupResult.customerName} ({lookupResult.customerPhoneMasked})
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge tone={lookupResult.paymentStatus === 'paid' ? 'blue' : 'amber'}>
                Payment: {lookupResult.paymentStatus.toUpperCase()}
              </Badge>
              <Badge
                tone={
                  lookupResult.handoverStatus === 'received_by_customer'
                    ? 'blue'
                    : lookupResult.readyForHandover
                      ? 'sky'
                      : 'slate'
                }
              >
                {HANDOVER_LABELS[lookupResult.handoverStatus] || lookupResult.handoverStatus}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 p-4 rounded-2xl">
            <div>
              <span className="text-slate-400 block">Handover Type</span>
              <strong className="inline-flex items-center gap-1 capitalize mt-0.5">
                {lookupResult.handoverType === 'delivery' ? (
                  <Truck className="w-3.5 h-3.5 text-blue-600" />
                ) : (
                  <Store className="w-3.5 h-3.5 text-blue-600" />
                )}
                {lookupResult.handoverType}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block">Specs</span>
              <strong>
                {lookupResult.totalPages} pgs • {lookupResult.copies}× • {lookupResult.paperSize}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block">Amount</span>
              <strong className="text-blue-700">{formatINR(lookupResult.totalAmount)}</strong>
            </div>
            <div>
              <span className="text-slate-400 block">Shop Status</span>
              <strong className="capitalize">{lookupResult.orderStatus.replaceAll('_', ' ')}</strong>
            </div>
          </div>

          {lookupResult.verificationBlockedUntil && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-800">
              Temporarily blocked until {formatDateTime(lookupResult.verificationBlockedUntil, lang)}{' '}
              after repeated invalid attempts.
            </div>
          )}

          {lookupResult.handoverStatus === 'received_by_customer' ? (
            <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 text-sm font-bold text-blue-900 flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0" />
              <span>
                Received by Customer — Verified{' '}
                {lookupResult.otpVerifiedAt ? formatDateTime(lookupResult.otpVerifiedAt, lang) : ''}
              </span>
            </div>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  Attempts remaining: <strong>{lookupResult.remainingAttempts} / 5</strong>
                </span>
                {lookupResult.otpExpiresAt && (
                  <span className={lookupResult.otpExpired ? 'text-rose-600 font-bold' : ''}>
                    {lookupResult.otpExpired ? 'OTP Expired' : 'Expires'}:{' '}
                    {formatDateTime(lookupResult.otpExpiresAt, lang)}
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  className="flex-1 h-12 rounded-xl border-2 border-slate-200 bg-white px-4 text-center text-xl font-extrabold tracking-[0.35em] outline-none focus:border-blue-600"
                />
                <Button
                  type="submit"
                  size="lg"
                  disabled={
                    busy ||
                    otpInput.length !== 6 ||
                    Boolean(lookupResult.verificationBlockedUntil) ||
                    lookupResult.paymentStatus !== 'paid'
                  }
                  className="h-12 px-8"
                >
                  <ShieldCheck className="w-5 h-5" />
                  Verify OTP
                </Button>
              </div>

              {isAdmin && lookupResult.paymentStatus === 'paid' && lookupResult.otpExpired && (
                <Button type="button" size="sm" variant="outline" onClick={handleRegenerate}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerate Fresh OTP for Customer
                </Button>
              )}
            </form>
          )}

          {/* Handover Audit History (NEVER contains OTP values) */}
          {history.length > 0 && (
            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-bold uppercase text-slate-500 mb-2">
                Handover Audit History
              </p>
              <div className="space-y-1.5 text-xs">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-xl"
                  >
                    <span>
                      <strong className="uppercase">{h.result}</strong> — {h.event_type}
                      {h.note ? ` (${h.note})` : ''}
                    </span>
                    <span className="text-slate-400 shrink-0">
                      {formatDateTime(h.created_at, lang)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
