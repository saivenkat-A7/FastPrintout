import { RotateCcw, Save, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { useApp } from '../../context/AppContext'
import { useLanguage } from '../../context/LanguageContext'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

export function PricingEditorCard() {
  const { t } = useLanguage()
  const { pricingConfig, updatePricingConfig, resetPricingConfig, addToast } = useApp()
  const ap = t.print.adminPricing

  const [draft, setDraft] = useState(() => structuredClone(pricingConfig))

  const updatePaperRate = (size, mode, side, value) => {
    const num = Math.max(0, Number(value) || 0)
    setDraft((prev) => ({
      ...prev,
      paperRates: {
        ...prev.paperRates,
        [size]: {
          ...prev.paperRates[size],
          [mode]: {
            ...prev.paperRates[size][mode],
            [side]: num,
          },
        },
      },
    }))
  }

  const updateFee = (group, key, value) => {
    const num = Math.max(0, Number(value) || 0)
    setDraft((prev) => ({
      ...prev,
      [group]: {
        ...prev[group],
        [key]: num,
      },
    }))
  }

  const handleSave = async () => {
    try {
      const saved = await updatePricingConfig(draft)
      setDraft(structuredClone(saved))
      addToast(ap.savedToast)
    } catch (err) {
      addToast(err?.message || 'Failed to update pricing rates.', 'error')
    }
  }

  const handleReset = async () => {
    try {
      const defaults = await resetPricingConfig()
      setDraft(structuredClone(defaults))
      addToast(ap.resetToast, 'info')
    } catch (err) {
      addToast(err?.message || 'Failed to reset pricing rates.', 'error')
    }
  }

  return (
    <Card>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
            <Settings2 className="w-4 h-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-lg text-slate-900">{ap.title}</h2>
              <Badge tone={pricingConfig.isSampleRates ? 'amber' : 'emerald'}>
                {pricingConfig.isSampleRates ? ap.sampleTag : ap.customTag}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{ap.subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={handleReset}>
            <RotateCcw className="w-3.5 h-3.5" />
            {ap.resetBtn}
          </Button>
          <Button size="sm" onClick={handleSave}>
            <Save className="w-3.5 h-3.5" />
            {ap.saveBtn}
          </Button>
        </div>
      </div>

      {/* Paper Rates Table */}
      <div className="mb-5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
          {ap.paperRatesTitle}
        </h3>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs font-bold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-3.5 py-2.5">{t.pricing.tableHeaders[0]}</th>
                <th className="px-3.5 py-2.5">{t.pricing.tableHeaders[1]}</th>
                <th className="px-3.5 py-2.5">{t.pricing.tableHeaders[2]}</th>
                <th className="px-3.5 py-2.5">{t.pricing.tableHeaders[3]}</th>
                <th className="px-3.5 py-2.5">{t.pricing.tableHeaders[4]}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {Object.entries(draft.paperRates).map(([size, row]) => (
                <tr key={size}>
                  <td className="px-3.5 py-2.5 font-bold text-slate-900">{size}</td>
                  {[
                    ['bw', 'single'],
                    ['bw', 'double'],
                    ['color', 'single'],
                    ['color', 'double'],
                  ].map(([mode, side]) => (
                    <td key={`${mode}-${side}`} className="px-3 py-2">
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        value={row[mode][side]}
                        onChange={(e) => updatePaperRate(size, mode, side, e.target.value)}
                        className="w-20 h-9 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 px-2.5 text-sm font-semibold outline-none"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Binding, Delivery, Scanning & Minimum Order Fees */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
            {ap.bindingRatesTitle}
          </h3>
          <div className="grid grid-cols-3 gap-2.5">
            {['staple', 'spiral', 'softcover'].map((key) => (
              <div key={key} className="bg-slate-50 rounded-xl p-2.5 border border-slate-200/80">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {t.print.bindings[key]}
                </label>
                <input
                  type="number"
                  min="0"
                  value={draft.bindingFees[key]}
                  onChange={(e) => updateFee('bindingFees', key, e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-bold outline-none focus:border-blue-500"
                />
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
            {ap.deliveryRatesTitle}
          </h3>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { key: 'near', label: '< 2 km' },
              { key: 'mid', label: '2–5 km' },
              { key: 'far', label: '5–8 km' },
            ].map((item) => (
              <div key={item.key} className="bg-slate-50 rounded-xl p-2.5 border border-slate-200/80">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {item.label}
                </label>
                <input
                  type="number"
                  min="0"
                  value={draft.deliveryFees[item.key]}
                  onChange={(e) => updateFee('deliveryFees', item.key, e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-bold outline-none focus:border-blue-500"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Scanning Charge & Minimum Order Amount */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 pt-5 border-t border-slate-100">
        <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80">
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Document Scanning Charge (per page, ₹)
          </label>
          <input
            type="number"
            min="0"
            value={draft.scanningFee ?? 5}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, scanningFee: Math.max(0, Number(e.target.value) || 0) }))
            }
            className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-bold outline-none focus:border-blue-500"
          />
        </div>
        <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80">
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Minimum Order Amount (₹)
          </label>
          <input
            type="number"
            min="0"
            value={draft.minOrderAmount ?? 0}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, minOrderAmount: Math.max(0, Number(e.target.value) || 0) }))
            }
            className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-bold outline-none focus:border-blue-500"
          />
        </div>
      </div>
    </Card>
  )
}
