import { CreditCard, Download, RefreshCw, Search } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../../context/AppContext'
import { useLanguage } from '../../context/LanguageContext'
import { adminApi, API_BASE_URL, getStoredSession } from '../../services/api'
import { formatDateTime, formatINR } from '../../utils/format'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

const TONES = {
  paid: 'emerald',
  pending: 'amber',
  failed: 'rose',
  refunded: 'sky',
}

export function AdminPaymentsTab() {
  const { lang } = useLanguage()
  const { addToast } = useApp()
  const [payments, setPayments] = useState([])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await adminApi.listPayments({
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
        ...(query.trim() ? { q: query.trim() } : {}),
      })
      setPayments(res.payments || [])
    } catch (err) {
      addToast(err?.message || 'Could not load payments.', 'error')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, query, addToast])

  useEffect(() => {
    load()
  }, [load])

  const handleRefund = async (p) => {
    const ref = window.prompt('Enter refund reference (optional):', '')
    if (ref === null) return
    try {
      await adminApi.recordRefund(p.id, { refundReference: ref })
      addToast('Refund status recorded.')
      load()
    } catch (err) {
      addToast(err?.message || 'Refund recording failed.', 'error')
    }
  }

  const handleExportCsv = async () => {
    try {
      const session = getStoredSession()
      const res = await fetch(`${API_BASE_URL}/api/admin/payments/export`, {
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      })
      if (!res.ok) throw new Error('Export failed.')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'fastprintout-transactions.csv'
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      addToast(err?.message || 'Could not export CSV.', 'error')
    }
  }

  return (
    <Card padding="p-0" className="overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-blue-600" />
          Payment Transactions
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={handleExportCsv}>
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </Button>
          <Button size="sm" variant="secondary" onClick={load} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order #, payment ref…"
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold outline-none"
        >
          <option value="all">All Payments</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Reference</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  No payment transactions found.
                </td>
              </tr>
            ) : (
              payments.map((p) => (
                <tr key={p.id} className="hover:bg-blue-50/30">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <p className="font-extrabold text-slate-900">
                      {p.print_orders?.order_number || '—'}
                    </p>
                    <p className="text-[11px] text-slate-400">{formatDateTime(p.created_at, lang)}</p>
                  </td>
                  <td className="px-4 py-3 capitalize whitespace-nowrap">
                    {String(p.payment_method || '').replaceAll('_', ' ')}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                    {p.razorpay_payment_id || p.payment_reference || '—'}
                    {p.refund_reference && (
                      <span className="block text-sky-700">Refund: {p.refund_reference}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-extrabold text-blue-700 whitespace-nowrap">
                    {formatINR(p.amount)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Badge tone={TONES[p.payment_status] || 'slate'}>
                      {p.payment_status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {p.payment_status === 'paid' ? (
                      <Button size="sm" variant="outline" onClick={() => handleRefund(p)}>
                        Record Refund
                      </Button>
                    ) : (
                      <span className="text-[11px] text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
