import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileSearch,
  FileText,
  Info,
  Loader2,
  Lock,
  Printer,
  ScanText,
  Sparkles,
  Tag,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useLanguage } from '../../context/LanguageContext'
import { aiApi } from '../../services/api'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

function stripBasicPii(text = '') {
  return String(text)
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/\b(?:\d[\s-]?){10,16}\b/g, '[REDACTED_NUMBER]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[REDACTED_ID]')
}

export function AiScannerPanel({
  doc,
  scanning,
  scanProgress,
  onRunScan,
  onDismissSuggestion,
  onApplySuggestion,
  onApplyRecommendation,
}) {
  const { t, lang } = useLanguage()
  const sc = t.print.scanner
  const [consented, setConsented] = useState(false)
  const [includeSummary, setIncludeSummary] = useState(true)
  const [geminiConsent, setGeminiConsent] = useState(false)
  const [geminiBusy, setGeminiBusy] = useState(false)
  const [geminiSummary, setGeminiSummary] = useState(null)
  const [geminiError, setGeminiError] = useState('')
  const [copied, setCopied] = useState(false)

  const result = doc?.scanResult || null
  const dismissedIds = new Set(doc?.dismissedSuggestions || [])
  const activeSuggestions = (result?.suggestions || []).filter(
    (item) => !dismissedIds.has(item.id)
  )

  const handleCopy = async () => {
    if (!result?.extractedText) return
    try {
      await navigator.clipboard.writeText(result.extractedText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard blocked
    }
  }

  const handleGeminiEnhance = async () => {
    if (!geminiConsent || !result?.extractedText) return
    setGeminiBusy(true)
    setGeminiError('')
    try {
      const data = await aiApi.analyze({
        extractedText: stripBasicPii(result.extractedText).slice(0, 4500),
        consent: true,
        lang,
        documentName: doc.name,
      })
      setGeminiSummary(data.summary)
    } catch (err) {
      setGeminiError(err?.message || 'Optional Gemini enhancement unavailable. Showing local summary.')
    } finally {
      setGeminiBusy(false)
    }
  }

  const rec = result?.recommendation

  return (
    <Card className="border-blue-200/80">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
            <ScanText className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 leading-tight">
              {sc.title}
            </h2>
            <p className="text-xs text-slate-500">{sc.subtitle}</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-bold">
          <Lock className="w-3 h-3" />
          {sc.privacyBadge}
        </span>
      </div>

      {/* Privacy Notice */}
      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-600 leading-relaxed mb-4">
        {sc.privacyText}
      </div>

      {!doc ? (
        <p className="text-xs sm:text-sm text-slate-500 py-4 text-center">{sc.noDocHint}</p>
      ) : (
        <div className="space-y-4">
          {/* Active Document Summary Strip */}
          <div className="rounded-xl bg-blue-50/50 border border-blue-200/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 font-bold text-slate-900">
              <FileText className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="truncate">{doc.name}</span>
            </div>
            <span className="font-semibold text-blue-800 shrink-0">
              {doc.totalPages} {t.print.pagesWord}
            </span>
          </div>

          {/* Local Scan Consent & Options */}
          <div className="space-y-2.5">
            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={consented}
                onChange={(e) => setConsented(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-blue-600 shrink-0 cursor-pointer"
              />
              <span className="leading-snug font-medium">{sc.consentLabel}</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeSummary}
                onChange={(e) => setIncludeSummary(e.target.checked)}
                className="w-4 h-4 rounded accent-blue-600 shrink-0 cursor-pointer"
              />
              <span>{sc.includeSummary}</span>
            </label>
          </div>

          {/* Scan Button */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant={result ? 'secondary' : 'primary'}
              size="md"
              disabled={!consented || scanning || doc.status === 'processing'}
              onClick={() => {
                setGeminiSummary(null)
                setGeminiError('')
                onRunScan?.({ includeSummary })
              }}
              className="min-h-[44px]"
            >
              {scanning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSearch className="w-4 h-4" />
              )}
              {result ? sc.rescanBtn : sc.scanBtn}
            </Button>

            {!consented && (
              <span className="text-[11px] font-medium text-amber-700">{sc.consentRequired}</span>
            )}
          </div>

          {/* Progress Bar */}
          {scanning && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold text-blue-800">
                <span>
                  {scanProgress.stage === 'ocr' ? sc.scanningOcr : sc.scanningInspect}
                </span>
                <span className="tabular-nums">{scanProgress.percent}%</span>
              </div>
              <div className="h-2 rounded-full bg-blue-100 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(5, scanProgress.percent)}%` }}
                  transition={{ duration: 0.25 }}
                  className="h-full rounded-full bg-blue-600"
                />
              </div>
            </div>
          )}

          {/* Analysis Results */}
          <AnimatePresence>
            {result && !scanning && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="pt-4 border-t border-slate-100 space-y-4"
              >
                {/* Status & Category Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold">
                    <Tag className="w-3.5 h-3.5" />
                    {sc.categoryLabel}: {sc.categories[result.category] || sc.categories.general}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                    {result.wordCount} {sc.wordsLabel}
                  </span>
                  {result.ocrConfidence !== null && (
                    <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-xs font-semibold">
                      {sc.confidenceLabel}: {result.ocrConfidence}%
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-slate-600 text-[11px] font-medium">
                    {result.ocrSource === 'pdf_text'
                      ? sc.sourcePdf
                      : result.ocrSource === 'tesseract'
                        ? sc.sourceOcr
                        : sc.sourceNone}
                  </span>
                </div>

                {/* Printing Recommendations */}
                {rec && (
                  <div className="rounded-2xl bg-gradient-to-br from-blue-50 to-white border border-blue-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-blue-900">
                        <Printer className="w-4 h-4 text-blue-600" />
                        <span>{sc.recTitle}</span>
                      </div>
                      <p className="text-xs font-bold text-slate-800">
                        {rec.paperSize} • {rec.colorMode === 'bw' ? t.print.bw : t.print.color} •{' '}
                        {rec.printSide === 'double' ? t.print.doubleSide : t.print.singleSide} •{' '}
                        {rec.orientation === 'landscape' ? t.print.landscape : t.print.portrait}
                        {rec.binding !== 'none' ? ` • ${t.print.bindings[rec.binding]}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {sc.recReasons?.[rec.reasonKey] || sc.recReasons?.general}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      className="shrink-0"
                      onClick={() => onApplyRecommendation?.(rec)}
                    >
                      {sc.recApply}
                    </Button>
                  </div>
                )}

                {/* Warnings / Suggestions */}
                {activeSuggestions.length === 0 ? (
                  <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-3 text-xs sm:text-sm font-semibold text-blue-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>{sc.allGood}</span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      {sc.suggestionsTitle}
                    </p>
                    {activeSuggestions.map((item) => {
                      const isWarn = item.severity === 'warning'
                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isWarn
                              ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                              : 'bg-sky-50/70 border-sky-200 text-sky-950'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 text-xs leading-relaxed">
                            {isWarn ? (
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            ) : (
                              <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                            )}
                            <div>
                              {item.type === 'blank_pages' && (
                                <p>
                                  <strong>{sc.blankMsg}</strong> {item.pages.join(', ')}
                                </p>
                              )}
                              {item.type === 'low_quality' && (
                                <p>
                                  <strong>{sc.qualityMsg}</strong> {item.pages.join(', ')} (
                                  {sc.qualityReasons[item.reason] || item.reason})
                                </p>
                              )}
                              {item.type === 'orientation_mismatch' && (
                                <p>
                                  <strong>{sc.orientMsg}</strong> {item.pages.join(', ')} →{' '}
                                  {item.suggestedOrientation === 'landscape'
                                    ? t.print.landscape
                                    : t.print.portrait}
                                </p>
                              )}
                              {item.type === 'low_ocr_confidence' && <p>{sc.lowConfMsg}</p>}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            {item.actionType === 'deselect_pages' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => onApplySuggestion?.(item)}
                              >
                                {sc.applyBlank}
                              </Button>
                            )}
                            {item.actionType === 'set_orientation' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => onApplySuggestion?.(item)}
                              >
                                {sc.applyOrient}{' '}
                                {item.suggestedOrientation === 'landscape'
                                  ? t.print.landscape
                                  : t.print.portrait}
                              </Button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDismissSuggestion?.(item.id)}
                              className="p-1.5 rounded-lg hover:bg-black/5 text-slate-600 cursor-pointer"
                              title={sc.dismiss}
                              aria-label={sc.dismiss}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* Summary (Local or Optional Gemini-Enhanced) */}
                {includeSummary && (geminiSummary || result.summary) && (
                  <div className="rounded-xl bg-blue-50/50 border border-blue-200/70 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900">
                        <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        {sc.summaryTitle}
                      </div>
                      {geminiSummary && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white">
                          {sc.geminiSummaryBadge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {geminiSummary || result.summary}
                    </p>
                  </div>
                )}

                {/* Optional Gemini Enhancement Opt-In */}
                {result.extractedText && result.extractedText.length >= 25 && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-2">
                    <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={geminiConsent}
                        onChange={(e) => setGeminiConsent(e.target.checked)}
                        className="mt-0.5 w-3.5 h-3.5 accent-blue-600 shrink-0"
                      />
                      <span>{sc.geminiOptIn}</span>
                    </label>
                    {geminiConsent && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={geminiBusy}
                        onClick={handleGeminiEnhance}
                      >
                        {geminiBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        )}
                        {sc.geminiEnhanceBtn}
                      </Button>
                    )}
                    {geminiError && (
                      <p className="text-[11px] font-medium text-amber-700">{geminiError}</p>
                    )}
                  </div>
                )}

                {/* Extracted Text */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      {sc.extractedTitle}
                    </p>
                    {result.extractedText && (
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copied ? sc.copied : sc.copyText}
                      </button>
                    )}
                  </div>
                  <div className="max-h-40 overflow-y-auto rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed font-mono">
                    {result.extractedText || sc.noTextYet}
                  </div>
                </div>

                {/* Honest Suggestion Disclaimer */}
                <p className="text-[11px] text-slate-500 italic leading-relaxed">
                  {sc.aiDisclaimer}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </Card>
  )
}
