import { motion } from 'framer-motion'
import { Check, FileText, MapPin, PackageCheck, Printer, Search, Store, Truck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { PageTransition } from '../components/ui/MotionPrimitives'
import { useApp } from '../context/AppContext'
import { useLanguage } from '../context/LanguageContext'
import { normalizeDbOrder, ordersApi } from '../services/api'
import {
  formatDateTime,
  formatINR,
  getStatusColorClasses,
  getStatusSteps,
} from '../utils/format'

const STEP_ICON = {
  received: FileText,
  reviewing: Search,
  printing: Printer,
  ready: Store,
  out_for_delivery: Truck,
  completed: PackageCheck,
}

export function TrackPage() {
  const { t, lang } = useLanguage()
  const { orders, backendLive } = useApp()
  const [params, setParams] = useSearchParams()

  const initialId = params.get('id') || orders[0]?.id || ''
  const [query, setQuery] = useState(initialId)
  const [activeId, setActiveId] = useState(initialId)
  const [remoteOrder, setRemoteOrder] = useState(null)

  useEffect(() => {
    const paramId = params.get('id')
    if (paramId) {
      setQuery(paramId)
      setActiveId(paramId)
    }
  }, [params])

  useEffect(() => {
    const trimmed = (activeId || '').trim()
    if (!backendLive || !trimmed) {
      setRemoteOrder(null)
      return
    }
    let cancelled = false
    ordersApi
      .getById(trimmed)
      .then((res) => {
        if (!cancelled && res?.order) {
          setRemoteOrder(normalizeDbOrder(res.order))
        }
      })
      .catch(() => {
        if (!cancelled) setRemoteOrder(null)
      })
    return () => {
      cancelled = true
    }
  }, [backendLive, activeId])

  const localMatch = orders.find(
    (o) => o.id.toLowerCase() === (activeId || '').trim().toLowerCase()
  )
  const foundOrder = remoteOrder || localMatch

  const handleSearch = (e) => {
    e.preventDefault()
    const trimmed = query.trim().toUpperCase()
    setActiveId(trimmed)
    if (trimmed) setParams({ id: trimmed })
  }

  const pickOrder = (id) => {
    setQuery(id)
    setActiveId(id)
    setParams({ id })
  }

  const steps = foundOrder ? getStatusSteps(foundOrder.fulfillment) : []
  const currentIdx = foundOrder
    ? foundOrder.status === 'cancelled'
      ? -1
      : steps.indexOf(foundOrder.status)
    : -1

  return (
    <PageTransition className="py-10 sm:py-14 bg-slate-50/50 min-h-[calc(100vh-4rem)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-8">
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            {t.track.title}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600">{t.track.subtitle}</p>
        </div>

        {/* Search Bar */}
        <Card className="p-3 sm:p-4 mb-6">
          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.track.placeholder}
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 text-sm font-semibold text-slate-900 outline-none uppercase"
              />
            </div>
            <Button type="submit" size="md" className="h-11 px-6">
              {t.track.searchBtn}
            </Button>
          </form>
        </Card>

        {/* Recent Orders Chips (only shown when customer has real orders) */}
        {orders.length > 0 && (
          <div className="mb-8 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-semibold text-slate-500 mr-1">{t.track.recentTitle}:</span>
            {orders.slice(0, 5).map((o) => {
              const active = foundOrder?.id === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => pickOrder(o.id)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  {o.id}
                </button>
              )
            })}
          </div>
        )}

        {!foundOrder ? (
          <Card className="text-center py-12">
            <p className="text-sm font-semibold text-slate-600">
              {activeId
                ? t.track.notFound
                : lang === 'te'
                  ? 'మీ ఆర్డర్ స్టేటస్ చూడటానికి పైన మీ ఆర్డర్ ID నమోదు చేయండి.'
                  : 'Enter your Order ID above to check live status updates.'}
            </p>
          </Card>
        ) : (
          <motion.div
            key={foundOrder.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            {/* Status Header + Timeline */}
            <Card className="p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-6 border-b border-slate-100">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {t.track.details.orderId}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
                    {foundOrder.id}
                  </h2>
                </div>
                <span
                  className={`inline-flex items-center px-3.5 py-1.5 rounded-full text-xs font-bold border self-start sm:self-center ${getStatusColorClasses(
                    foundOrder.status
                  )}`}
                >
                  {t.track.statuses[foundOrder.status] || foundOrder.status}
                </span>
              </div>

              <div className="mt-6 space-y-5">
                {steps.map((stepKey, idx) => {
                  const Icon = STEP_ICON[stepKey] || FileText
                  const done = currentIdx >= idx
                  const isCurrent = currentIdx === idx
                  return (
                    <div key={stepKey} className="flex items-start gap-4 relative">
                      {idx < steps.length - 1 && (
                        <div
                          className={`absolute left-[19px] top-10 bottom-[-20px] w-0.5 ${
                            currentIdx > idx ? 'bg-blue-500' : 'bg-slate-200'
                          }`}
                        />
                      )}
                      <div
                        className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
                          isCurrent
                            ? 'bg-blue-600 text-white border-blue-600 ring-4 ring-blue-100'
                            : done
                              ? 'bg-blue-50 text-blue-700 border-blue-500'
                              : 'bg-white text-slate-400 border-slate-200'
                        }`}
                      >
                        {done && !isCurrent ? (
                          <Check className="w-4 h-4 stroke-[3]" />
                        ) : (
                          <Icon className="w-4 h-4" />
                        )}
                      </div>
                      <div className="pt-1.5">
                        <p
                          className={`text-sm font-bold ${
                            done ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {t.track.statuses[stepKey]}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {t.track.statusDesc[stepKey]}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>

            {/* Details Grid */}
            <Card className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-sm">
              <div>
                <p className="text-xs font-bold uppercase text-slate-400 mb-1">
                  {t.track.details.file}
                </p>
                <p className="font-bold text-slate-900 truncate">{foundOrder.fileName}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-slate-400 mb-1">
                  {t.track.details.specs}
                </p>
                <p className="font-semibold text-slate-800">
                  {foundOrder.selectedPages?.length || foundOrder.totalPages} pgs •{' '}
                  {foundOrder.copies}× • {foundOrder.paperSize} •{' '}
                  {foundOrder.colorMode === 'bw' ? 'B&W' : 'Colour'}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-slate-400 mb-1">
                  {t.track.details.fulfillment}
                </p>
                <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  {foundOrder.fulfillment === 'delivery' ? t.print.delivery : t.print.pickup}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-slate-400 mb-1">
                  {t.track.details.placed}
                </p>
                <p className="font-semibold text-slate-800">
                  {formatDateTime(foundOrder.createdAt, lang)}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-slate-400 mb-1">
                  {t.track.details.total}
                </p>
                <p className="font-display text-xl font-extrabold text-blue-700">
                  {formatINR(foundOrder.pricing?.total)}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-slate-400 mb-1">
                  Payment Status
                </p>
                <p className="font-bold text-slate-800 capitalize">
                  {foundOrder.paymentStatus === 'paid' ? 'Payment Successful' : foundOrder.paymentStatus || 'Pending'}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-slate-400 mb-1">
                  Customer Handover
                </p>
                <p className="font-bold text-blue-700 capitalize">
                  {foundOrder.handoverStatus === 'received_by_customer'
                    ? 'OTP Verified • Received by Customer'
                    : foundOrder.handoverStatus === 'otp_verified'
                      ? 'OTP Verified'
                      : 'Awaiting Customer'}
                </p>
              </div>
              {foundOrder.address && (
                <div className="sm:col-span-2 lg:col-span-3 pt-3 border-t border-slate-100">
                  <p className="text-xs font-bold uppercase text-slate-400 mb-1">
                    {t.print.addressLabel}
                  </p>
                  <p className="font-medium text-slate-700">{foundOrder.address}</p>
                </div>
              )}
            </Card>
          </motion.div>
        )}
      </div>
    </PageTransition>
  )
}
