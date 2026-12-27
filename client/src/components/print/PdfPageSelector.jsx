import { AnimatePresence, motion } from 'framer-motion'
import { Check, Loader2, Maximize2, X } from 'lucide-react'
import { useState } from 'react'
import { useLanguage } from '../../context/LanguageContext'
import { parsePageRange } from '../../utils/pdfUtils'
import { Button } from '../ui/Button'

export function PdfPageSelector({
  loading,
  totalPages,
  previews,
  selectedPages,
  onChangeSelectedPages,
  onChangeManualTotal,
  onRequestZoom,
  truncated,
  errorMsg,
}) {
  const { t } = useLanguage()
  const [rangeInput, setRangeInput] = useState('')
  const [rangeError, setRangeError] = useState('')
  const [zoomed, setZoomed] = useState(null)

  const selectedSet = new Set(selectedPages)

  const togglePage = (pageNum) => {
    const next = new Set(selectedSet)
    if (next.has(pageNum)) next.delete(pageNum)
    else next.add(pageNum)
    onChangeSelectedPages(Array.from(next).sort((a, b) => a - b))
    setRangeError('')
  }

  const selectAll = () => {
    onChangeSelectedPages(Array.from({ length: totalPages }, (_, i) => i + 1))
    setRangeInput('')
    setRangeError('')
  }

  const clearAll = () => {
    onChangeSelectedPages([])
    setRangeError('')
  }

  const applyRange = (e) => {
    e.preventDefault()
    const parsed = parsePageRange(rangeInput, totalPages)
    if (!parsed) {
      setRangeError(t.print.rangeInvalid)
      return
    }
    setRangeError('')
    onChangeSelectedPages(parsed)
  }

  const openZoom = async (page) => {
    if (onRequestZoom) {
      const hiRes = await onRequestZoom(page.pageNumber)
      setZoomed({ pageNumber: page.pageNumber, src: hiRes || page.dataUrl })
    } else {
      setZoomed({ pageNumber: page.pageNumber, src: page.dataUrl })
    }
  }

  if (loading) {
    return (
      <div className="py-10 flex flex-col items-center justify-center gap-3 text-blue-700">
        <Loader2 className="w-7 h-7 animate-spin" />
        <p className="text-sm font-semibold">{t.print.loadingPdf}</p>
      </div>
    )
  }

  if (totalPages === 0) return null

  return (
    <div className="mt-5 space-y-4">
      {errorMsg && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 font-medium">
          {errorMsg}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs sm:text-sm font-bold text-slate-900">
            <span className="text-blue-700">{selectedPages.length}</span> {t.print.of}{' '}
            {totalPages} {t.print.pagesWord} {t.print.selectedCount}
          </span>
          <button
            type="button"
            onClick={selectAll}
            className="text-xs font-semibold text-blue-700 hover:underline px-2 py-1 cursor-pointer"
          >
            {t.print.selectAll}
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-1 py-1 cursor-pointer"
          >
            {t.print.deselectAll}
          </button>
        </div>

        {/* Custom Range Form */}
        <form onSubmit={applyRange} className="flex items-center gap-2">
          <input
            type="text"
            value={rangeInput}
            onChange={(e) => setRangeInput(e.target.value)}
            placeholder={t.print.rangeLabel}
            aria-label={t.print.rangeLabel}
            className="w-44 sm:w-52 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none"
          />
          <Button type="submit" variant="secondary" size="sm">
            {t.print.rangeApply}
          </Button>
        </form>
      </div>

      {rangeError && <p className="text-xs font-semibold text-rose-600">{rangeError}</p>}

      {/* Manual Page Count fallback if PDF had no previews */}
      {previews.length === 0 && (
        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-slate-700">{t.print.manualPages}</label>
          <input
            type="number"
            min={1}
            max={500}
            value={totalPages}
            onChange={(e) => onChangeManualTotal?.(Math.max(1, Number(e.target.value) || 1))}
            className="w-24 border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-semibold"
          />
        </div>
      )}

      {/* Thumbnails Grid */}
      {previews.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 max-h-[420px] overflow-y-auto pr-1 pb-1">
          {previews.map((page) => {
            const isSelected = selectedSet.has(page.pageNumber)
            return (
              <motion.div
                key={page.pageNumber}
                layout
                whileHover={{ y: -2 }}
                className={`group relative rounded-2xl overflow-hidden border-2 transition-all bg-white ${
                  isSelected
                    ? 'border-blue-500 shadow-md shadow-blue-600/12'
                    : 'border-slate-200 opacity-60 hover:opacity-95'
                }`}
              >
                <button
                  type="button"
                  onClick={() => togglePage(page.pageNumber)}
                  className="block w-full text-left cursor-pointer"
                  aria-pressed={isSelected}
                  aria-label={`Page ${page.pageNumber}`}
                >
                  <div className="aspect-[3/4] bg-slate-100 overflow-hidden">
                    <img
                      src={page.dataUrl}
                      alt={`Page ${page.pageNumber}`}
                      className="w-full h-full object-contain bg-white"
                    />
                  </div>
                  <div className="px-2.5 py-2 flex items-center justify-between bg-white border-t border-slate-100">
                    <span className="text-xs font-bold text-slate-800">P.{page.pageNumber}</span>
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-200 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => openZoom(page)}
                  className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-slate-900/70 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
                  aria-label={`${t.print.previewZoom} ${page.pageNumber}`}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )
          })}
        </div>
      )}

      {truncated && (
        <p className="text-xs text-slate-500">
          Showing first {previews.length} previews for performance. Range selection applies to all{' '}
          {totalPages} pages.
        </p>
      )}

      {/* High-Res Preview Modal */}
      <AnimatePresence>
        {zoomed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomed(null)}
            className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h4 className="font-bold text-slate-900 text-sm">
                  {t.print.previewZoom} #{zoomed.pageNumber}
                </h4>
                <button
                  type="button"
                  onClick={() => setZoomed(null)}
                  className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-600 cursor-pointer"
                  aria-label={t.print.close}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 overflow-auto bg-slate-100 flex items-center justify-center">
                <img
                  src={zoomed.src}
                  alt={`Preview page ${zoomed.pageNumber}`}
                  className="max-h-[72vh] rounded-lg shadow-md bg-white"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
