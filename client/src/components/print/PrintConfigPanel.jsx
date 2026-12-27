import { Minus, Plus, RectangleHorizontal, RectangleVertical } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useLanguage } from '../../context/LanguageContext'
import { formatINR } from '../../utils/format'

export function PrintConfigPanel({ config, onChange, activeDocName }) {
  const { t } = useLanguage()
  const { pricingConfig } = useApp()

  const set = (key, value) => onChange({ ...config, [key]: value })
  const paperSizes = Object.keys(pricingConfig.paperRates)
  const bindingKeys = Object.keys(pricingConfig.bindingFees)

  return (
    <div className="space-y-6">
      {activeDocName && (
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-800 max-w-full">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
          <span className="truncate">{activeDocName}</span>
        </div>
      )}

      {/* Color Mode */}
      <div>
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2.5">
          {t.print.colorMode}
        </label>
        <div className="grid grid-cols-2 gap-3">
          {[
            { id: 'bw', title: t.print.bw, desc: t.print.bwDesc, swatch: 'from-slate-800 to-slate-500' },
            {
              id: 'color',
              title: t.print.color,
              desc: t.print.colorDesc,
              swatch: 'from-blue-500 via-amber-400 to-sky-500',
            },
          ].map((opt) => {
            const active = config.colorMode === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => set('colorMode', opt.id)}
                className={`min-h-[76px] text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-blue-300'
                }`}
              >
                <div className={`h-2 w-12 rounded-full bg-gradient-to-r ${opt.swatch} mb-2.5`} />
                <p className="text-sm font-bold text-slate-900">{opt.title}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Paper Size & Print Side */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2.5">
            {t.print.paperSize}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {paperSizes.map((size) => {
              const active = config.paperSize === size
              const rate = pricingConfig.paperRates[size][config.colorMode][config.printSide]
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => set('paperSize', size)}
                  className={`min-h-[58px] py-2.5 px-2 rounded-xl border-2 text-center transition-all cursor-pointer ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                  }`}
                >
                  <span className="block text-sm font-bold">{size}</span>
                  <span className="block text-[10px] font-semibold text-blue-700">
                    {formatINR(rate)}/pg
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2.5">
            {t.print.printSide}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'single', label: t.print.singleSide },
              { id: 'double', label: t.print.doubleSide, tag: t.print.saveTag },
            ].map((side) => {
              const active = config.printSide === side.id
              return (
                <button
                  key={side.id}
                  type="button"
                  onClick={() => set('printSide', side.id)}
                  className={`min-h-[58px] py-2.5 px-3 rounded-xl border-2 text-center transition-all cursor-pointer ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                  }`}
                >
                  <span className="block text-xs sm:text-sm font-bold">{side.label}</span>
                  {side.tag && (
                    <span className="block text-[10px] font-bold text-blue-700 mt-0.5">
                      {side.tag}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Orientation & Copies */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2.5">
            {t.print.orientation}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'portrait', label: t.print.portrait, icon: RectangleVertical },
              { id: 'landscape', label: t.print.landscape, icon: RectangleHorizontal },
            ].map((opt) => {
              const Icon = opt.icon
              const active = config.orientation === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => set('orientation', opt.id)}
                  className={`min-h-[48px] px-3 py-2 rounded-xl border-2 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2.5">
            {t.print.copies}
          </label>
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => set('copies', Math.max(1, config.copies - 1))}
              className="w-10 h-10 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
              aria-label="Decrease copies"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              type="number"
              min={1}
              max={500}
              value={config.copies}
              onChange={(e) =>
                set('copies', Math.max(1, Math.min(500, Math.floor(Number(e.target.value) || 1))))
              }
              className="w-16 text-center text-base font-extrabold text-slate-900 outline-none"
              aria-label={t.print.copies}
            />
            <button
              type="button"
              onClick={() => set('copies', Math.min(500, config.copies + 1))}
              className="w-10 h-10 rounded-lg bg-blue-50 hover:bg-blue-100 flex items-center justify-center text-blue-700 cursor-pointer"
              aria-label="Increase copies"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Binding */}
      <div>
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
          {t.print.binding}
        </label>
        <select
          value={config.binding}
          onChange={(e) => set('binding', e.target.value)}
          className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 focus:border-blue-500 outline-none"
        >
          {bindingKeys.map((key) => (
            <option key={key} value={key}>
              {t.print.bindings[key]}{' '}
              {pricingConfig.bindingFees[key] > 0
                ? `(+${formatINR(pricingConfig.bindingFees[key])})`
                : ''}
            </option>
          ))}
        </select>
      </div>

      {/* Special Instructions */}
      <div>
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
          {t.print.notesLabel}
        </label>
        <textarea
          rows={2}
          value={config.notes}
          onChange={(e) => set('notes', e.target.value)}
          placeholder={t.print.notesPlaceholder}
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none resize-none"
        />
      </div>
    </div>
  )
}
