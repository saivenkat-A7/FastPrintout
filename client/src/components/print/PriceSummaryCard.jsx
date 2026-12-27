import { motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, Lock, ReceiptText } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useLanguage } from '../../context/LanguageContext'
import { formatINR } from '../../utils/format'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

export function PriceSummaryCard({ batchPricing, documents, submitting, onPlaceOrder }) {
  const { t } = useLanguage()
  const { pricingConfig } = useApp()

  return (
    <Card className="lg:sticky lg:top-24 border-blue-200/80">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <ReceiptText className="w-4 h-4 text-blue-600" />
          <h3 className="font-display font-bold text-base text-slate-900">
            {t.print.summaryTitle}
          </h3>
        </div>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
          {documents.length} {t.print.docsCountLabel}
        </span>
      </div>

      {/* Configurable Rate Indicator */}
      <div className="mb-3.5 text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            pricingConfig.isSampleRates ? 'bg-amber-500' : 'bg-blue-500'
          }`}
        />
        <span>
          {pricingConfig.isSampleRates ? t.print.sampleRatesBadge : t.print.adminRatesBadge}
        </span>
      </div>

      {documents.length === 0 ? (
        <p className="text-xs text-slate-500 bg-slate-50 rounded-xl px-3 py-3 border border-dashed border-slate-200 mb-4 leading-relaxed">
          {t.print.noFileHint}
        </p>
      ) : (
        <div className="space-y-2 mb-4 max-h-44 overflow-y-auto pr-0.5">
          {documents.map((doc, idx) => {
            const line = batchPricing.items[idx]
            return (
              <div
                key={doc.id}
                className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 text-xs"
              >
                <div className="flex justify-between gap-2 font-semibold text-slate-900">
                  <span className="truncate">{doc.name}</span>
                  <span className="shrink-0 text-blue-700">{formatINR(line?.subtotal || 0)}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {doc.selectedPages.length} pgs × {doc.config.copies} • {doc.config.paperSize} •{' '}
                  {doc.config.colorMode === 'bw' ? t.hero.mock.bw : t.hero.mock.color} •{' '}
                  {doc.config.printSide === 'double' ? t.print.doubleSide : t.print.singleSide}
                </p>
              </div>
            )
          })}
        </div>
      )}

      <div className="space-y-2 text-sm pb-4 border-b border-slate-100">
        <div className="flex justify-between text-slate-600">
          <span>
            {t.print.printingCost} ({batchPricing.totalPrintedPages} {t.print.pagesWord})
          </span>
          <span className="font-semibold text-slate-900">
            {formatINR(batchPricing.printingCost)}
          </span>
        </div>

        {batchPricing.duplexSavings > 0 && (
          <div className="flex justify-between text-blue-700 text-xs font-semibold">
            <span>{t.print.duplexDiscount}</span>
            <span>− {formatINR(batchPricing.duplexSavings)}</span>
          </div>
        )}

        {batchPricing.bindingCost > 0 && (
          <div className="flex justify-between text-slate-600">
            <span>{t.print.bindingCost}</span>
            <span className="font-semibold text-slate-900">
              {formatINR(batchPricing.bindingCost)}
            </span>
          </div>
        )}

        <div className="flex justify-between text-slate-600">
          <span>{t.print.deliveryFee}</span>
          <span className="font-semibold text-slate-900">
            {batchPricing.deliveryFee === 0 ? t.pricing.free : formatINR(batchPricing.deliveryFee)}
          </span>
        </div>

        <div className="flex justify-between text-xs text-slate-500 pt-1">
          <span>{t.print.sheetsLabel}</span>
          <span className="font-semibold text-slate-700">{batchPricing.totalSheets}</span>
        </div>
      </div>

      <div className="pt-4 pb-5 flex items-baseline justify-between">
        <span className="text-sm font-bold text-slate-900">{t.print.total}</span>
        <motion.span
          key={batchPricing.total}
          initial={{ scale: 0.92, color: '#2563eb' }}
          animate={{ scale: 1, color: '#0f172a' }}
          className="font-display text-3xl font-extrabold tracking-tight tabular-nums"
        >
          {formatINR(batchPricing.total)}
        </motion.span>
      </div>

      <Button
        size="lg"
        className="w-full min-h-[48px]"
        disabled={submitting}
        onClick={onPlaceOrder}
      >
        {submitting ? t.print.placingOrder : t.print.placeOrder}
        <ArrowRight className="w-4 h-4" />
      </Button>

      <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
        <Lock className="w-3.5 h-3.5 text-blue-600" />
        <span>Private & Encrypted</span>
        <span>•</span>
        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
        <span>No Hidden Fees</span>
      </div>
    </Card>
  )
}
