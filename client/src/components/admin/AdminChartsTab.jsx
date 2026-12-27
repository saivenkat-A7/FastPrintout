import { motion } from 'framer-motion'
import { BarChart3, History, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLanguage } from '../../context/LanguageContext'
import { adminApi } from '../../services/api'
import { formatDateTime, formatINR } from '../../utils/format'
import { Card } from '../ui/Card'

export function AdminChartsTab() {
  const { lang, t } = useLanguage()
  const [days, setDays] = useState(14)
  const [loading, setLoading] = useState(true)
  const [analytics, setAnalytics] = useState(null)
  const [logs, setLogs] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.all([adminApi.analytics(days), adminApi.auditLogs()])
      .then(([anaRes, logRes]) => {
        if (!active) return
        setAnalytics(anaRes.analytics)
        setLogs(logRes.logs || [])
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Could not load analytics.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [days])

  if (loading) {
    return (
      <Card className="py-14 flex items-center justify-center gap-2 text-blue-700">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span className="text-sm font-semibold">Loading real database analytics…</span>
      </Card>
    )
  }

  if (error || !analytics) {
    return (
      <Card className="py-10 text-center text-sm font-semibold text-rose-600">
        {error || 'No analytics data available.'}
      </Card>
    )
  }

  const maxOrders = Math.max(1, ...analytics.ordersByDay.map((d) => d.orders))
  const maxRevenue = Math.max(1, ...analytics.revenueByDay.map((d) => d.revenue))
  const bwCount = analytics.printTypeDistribution?.bw || 0
  const colorCount = analytics.printTypeDistribution?.color || 0
  const totalPrintSplit = Math.max(1, bwCount + colorCount)
  const maxService = Math.max(1, ...(analytics.topServices || []).map((s) => s.count))

  return (
    <div className="space-y-5">
      {/* Date filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-blue-600" />
          {lang === 'te' ? 'విశ్లేషణలు & నివేదికలు' : 'Analytics & Reports'}
        </h2>
        <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 gap-1">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                days === d ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {/* Orders by Day & Revenue by Day */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <h3 className="text-sm font-bold text-slate-900 mb-4">
            {lang === 'te' ? 'రోజువారీ ఆర్డర్లు' : 'Orders by Day'} ({analytics.totalOrders})
          </h3>
          <div className="h-44 flex items-end gap-1.5">
            {analytics.ordersByDay.map((d) => {
              const pct = Math.max(d.orders > 0 ? 10 : 2, (d.orders / maxOrders) * 100)
              return (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-1 min-w-0 group">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${pct}%` }}
                    transition={{ duration: 0.4 }}
                    className={`w-full rounded-t-md ${d.orders > 0 ? 'bg-blue-600' : 'bg-slate-200'}`}
                    title={`${d.date}: ${d.orders} orders`}
                  />
                  <span className="text-[9px] text-slate-400 truncate">{d.date.slice(8)}</span>
                </div>
              )
            })}
          </div>
        </Card>

        <Card>
          <h3 className="text-sm font-bold text-slate-900 mb-4">
            {lang === 'te' ? 'రోజువారీ ఆదాయం' : 'Revenue by Day'} ({formatINR(analytics.revenue)})
          </h3>
          <div className="h-44 flex items-end gap-1.5">
            {analytics.revenueByDay.map((d) => {
              const pct = Math.max(d.revenue > 0 ? 10 : 2, (d.revenue / maxRevenue) * 100)
              return (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${pct}%` }}
                    transition={{ duration: 0.4 }}
                    className={`w-full rounded-t-md ${d.revenue > 0 ? 'bg-sky-500' : 'bg-slate-200'}`}
                    title={`${d.date}: ${formatINR(d.revenue)}`}
                  />
                  <span className="text-[9px] text-slate-400 truncate">{d.date.slice(8)}</span>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      {/* Distribution Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Card>
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            {lang === 'te' ? 'ఆర్డర్ స్టేటస్' : 'Orders by Status'}
          </h3>
          <div className="space-y-2.5 text-xs">
            {Object.entries(analytics.ordersByStatus).length === 0 ? (
              <p className="text-slate-400">No orders in this window.</p>
            ) : (
              Object.entries(analytics.ordersByStatus).map(([status, count]) => (
                <div key={status}>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span>{t.track.statuses[status] || status}</span>
                    <span>{count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-500"
                      style={{ width: `${(count / Math.max(1, analytics.totalOrders)) * 100}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            {lang === 'te' ? 'ప్రింట్ రకం & కస్టమర్లు' : 'Print Type & Customers'}
          </h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>B&W ({bwCount})</span>
                <span>Colour ({colorCount})</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 overflow-hidden flex">
                <div
                  className="bg-slate-800 h-full"
                  style={{ width: `${(bwCount / totalPrintSplit) * 100}%` }}
                />
                <div
                  className="bg-blue-500 h-full"
                  style={{ width: `${(colorCount / totalPrintSplit) * 100}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <div className="rounded-xl bg-blue-50 p-3 text-center">
                <p className="text-[11px] font-bold text-blue-700">New</p>
                <p className="font-display text-2xl font-extrabold text-blue-950">
                  {analytics.newVsReturning?.newCustomers || 0}
                </p>
              </div>
              <div className="rounded-xl bg-slate-100 p-3 text-center">
                <p className="text-[11px] font-bold text-slate-600">Returning</p>
                <p className="font-display text-2xl font-extrabold text-slate-900">
                  {analytics.newVsReturning?.returningCustomers || 0}
                </p>
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            {lang === 'te' ? 'అత్యధిక సేవలు' : 'Most Requested Services'}
          </h3>
          <div className="space-y-2.5 text-xs">
            {(analytics.topServices || []).length === 0 ? (
              <p className="text-slate-400">No service data yet.</p>
            ) : (
              analytics.topServices.map((svc) => (
                <div key={svc.label}>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span className="truncate">{svc.label}</span>
                    <span>{svc.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{ width: `${(svc.count / maxService) * 100}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Audit Logs */}
      <Card>
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
          <History className="w-4 h-4 text-blue-600" />
          {lang === 'te' ? 'అడ్మిన్ యాక్టివిటీ లాగ్' : 'Admin Audit Logs'}
        </h3>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-400">No logged administrative actions yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto text-xs">
            {logs.map((entry) => (
              <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-slate-900">{entry.action}</span>{' '}
                  <span className="text-slate-500">
                    ({entry.target_type}: {entry.target_id})
                  </span>
                </div>
                <span className="text-slate-400 shrink-0">
                  {formatDateTime(entry.created_at, lang)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
