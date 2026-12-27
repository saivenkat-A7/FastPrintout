import { motion } from 'framer-motion'
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../context/LanguageContext'
import { formatPageRange, parsePageRange } from '../../utils/pdfUtils'
import { Button } from '../ui/Button'

export function PdfPreviewPanel({
  doc,
  hasPdfBuffer = false,
  onChangeSelectedPages,
  onChangeManualTotal,
  onRequestHighRes,
}) {
  const { t } = useLanguage()
  const [currentPage, setCurrentPage] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [hiResUrl, setHiResUrl] = useState(null)
  const [loadingHiRes, setLoadingHiRes] = useState(false)
  const [rangeInput, setRangeInput] = useState('')
  const [rangeError, setRangeError] = useState('')
  const hiResCacheRef = useRef(new Map())

  // Reset viewer page when active doc switches
  useEffect(() => {
    setCurrentPage(1)
    setZoom(1)
    setHiResUrl(null)
    setRangeError('')
    setRangeInput(doc ? formatPageRange(doc.selectedPages) : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id])

  // Keep range input synced when pages are toggled via thumbnails or scanner skip
  useEffect(() => {
    if (doc) {
      setRangeInput(formatPageRange(doc.selectedPages))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.selectedPages?.join(',')])

  // ALWAYS render a razor-sharp HiDPI PNG for the active PDF page (including at 100% zoom!)
  useEffect(() => {
    let cancelled = false
    if (!doc || doc.isImage || !hasPdfBuffer) {
      setHiResUrl(null)
      setLoadingHiRes(false)
      return
    }
    const dpr = Math.min(2.5, Math.max(1.8, window.devicePixelRatio || 2))
    const targetScale = Math.min(3.6, Math.max(2.2, zoom * dpr))
    const cacheKey = `${doc.id}:${currentPage}:${Math.round(targetScale * 10)}`
    const cached = hiResCacheRef.current.get(cacheKey)
    if (cached) {
      setHiResUrl(cached)
      setLoadingHiRes(false)
      return
    }

    setLoadingHiRes(true)
    onRequestHighRes?.(currentPage, targetScale)
      .then((url) => {
        if (url) {
          hiResCacheRef.current.set(cacheKey, url)
          if (!cancelled) setHiResUrl(url)
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHiRes(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id, currentPage, zoom, hasPdfBuffer])

  if (!doc || doc.status === 'processing') {
    if (doc?.status === 'processing') {
      return (
        <div className="py-12 flex flex-col items-center justify-center gap-3 text-blue-700">
          <Loader2 className="w-7 h-7 animate-spin" />
          <p className="text-sm font-semibold">
            {t.print.loadingPdf} ({doc.progress}%)
          </p>
        </div>
      )
    }
    return null
  }

  const totalPages = doc.totalPages || 0
  const selectedSet = new Set(doc.selectedPages || [])
  const blankSet = new Set(doc.scanResult?.blankPages || [])
  const activeThumb = doc.previews.find((p) => p.pageNumber === currentPage) || doc.previews[0]
  const displaySrc = hiResUrl || activeThumb?.dataUrl
  const isCurrentSelected = selectedSet.has(currentPage)
  const isLandscape = doc.config?.orientation === 'landscape'

  const togglePage = (pageNum) => {
    const next = new Set(selectedSet)
    if (next.has(pageNum)) next.delete(pageNum)
    else next.add(pageNum)
    onChangeSelectedPages(Array.from(next).sort((a, b) => a - b))
    setRangeError('')
  }

  const selectAll = () => {
    onChangeSelectedPages(Array.from({ length: totalPages }, (_, i) => i + 1))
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
    if (parsed[0]) setCurrentPage(parsed[0])
  }

  const goPrev = () => setCurrentPage((p) => Math.max(1, p - 1))
  const goNext = () => setCurrentPage((p) => Math.min(doc.previews.length || totalPages, p + 1))

  return (
    <div className="mt-5 pt-5 border-t border-slate-100 space-y-4">
      {doc.error && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 font-medium">
          {doc.error}
        </div>
      )}

      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 rounded-2xl p-3 border border-slate-200/80">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs sm:text-sm font-bold text-slate-900 mr-1">
            {t.print.previewTitle}:
          </h3>
          <span className="text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
            {doc.selectedPages.length} {t.print.of} {totalPages} {t.print.pagesWord}
          </span>
          <button
            type="button"
            onClick={selectAll}
            className="text-xs font-semibold text-blue-700 hover:underline px-1.5 py-1 cursor-pointer min-h-[32px]"
          >
            {t.print.selectAll}
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-1 py-1 cursor-pointer min-h-[32px]"
          >
            {t.print.deselectAll}
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 self-start sm:self-center">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.25).toFixed(2))))}
            aria-label={t.print.zoomOut}
            className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:border-blue-300 flex items-center justify-center text-slate-700 cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="w-12 text-center text-xs font-bold text-slate-700 tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.25, Number((z + 0.25).toFixed(2))))}
            aria-label={t.print.zoomIn}
            className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:border-blue-300 flex items-center justify-center text-slate-700 cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          {zoom !== 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label={t.print.zoomReset}
              className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:border-blue-300 flex items-center justify-center text-slate-500 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Preview Stage */}
      {doc.previews.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-100/90 overflow-hidden">
          <div className="max-h-[560px] overflow-auto p-4 sm:p-6 flex items-start justify-center">
            <motion.div
              key={`${doc.id}-${currentPage}-${isLandscape ? 'l' : 'p'}`}
              initial={{ opacity: 0.4, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              className={`relative bg-white rounded-xl shadow-lg border-2 p-2 transition-all mx-auto shrink-0 ${
                isCurrentSelected ? 'border-blue-500/80' : 'border-slate-300 opacity-65'
              }`}
              style={{
                width: `${Math.round((isLandscape ? 560 : 440) * zoom)}px`,
                maxWidth: zoom <= 1 ? '100%' : 'none',
              }}
            >
              {loadingHiRes && (
                <div className="absolute top-3 right-3 z-10 w-7 h-7 rounded-full bg-white/90 shadow flex items-center justify-center">
                  <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                </div>
              )}

              {blankSet.has(currentPage) && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold">
                  <AlertTriangle className="w-3 h-3" />
                  {t.print.blankBadge}
                </div>
              )}

              {displaySrc && (
                <img
                  src={displaySrc}
                  alt={`${doc.name} - ${t.print.pageLabel} ${currentPage}`}
                  className={`w-full rounded-lg bg-white object-contain ${
                    isLandscape ? 'aspect-[1.414/1]' : 'aspect-[1/1.414]'
                  } ${doc.config?.colorMode === 'bw' ? 'grayscale' : ''}`}
                />
              )}
            </motion.div>
          </div>

          {/* Preview Footer: Navigation + Include Toggle */}
          <div className="px-3 sm:px-4 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goPrev}
                disabled={currentPage <= 1}
                aria-label={t.print.prevPage}
                className="w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold text-slate-800 px-2 tabular-nums">
                {t.print.pageLabel} {currentPage} / {doc.previews.length}
              </span>
              <button
                type="button"
                onClick={goNext}
                disabled={currentPage >= doc.previews.length}
                aria-label={t.print.nextPage}
                className="w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => togglePage(currentPage)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                isCurrentSelected
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-100 text-slate-600 border-slate-200 hover:border-blue-400'
              }`}
            >
              <Check className={`w-3.5 h-3.5 ${isCurrentSelected ? 'opacity-100' : 'opacity-40'}`} />
              {isCurrentSelected ? t.print.includeInPrint : t.print.excludedFromPrint}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <label className="text-xs font-semibold text-slate-700">{t.print.manualPages}</label>
          <input
            type="number"
            min={1}
            max={500}
            value={totalPages}
            onChange={(e) => onChangeManualTotal?.(Math.max(1, Number(e.target.value) || 1))}
            className="w-24 border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-semibold bg-white"
          />
        </div>
      )}

      {/* Range Selector Form */}
      <form onSubmit={applyRange} className="flex flex-col sm:flex-row sm:items-center gap-2">
        <label className="text-xs font-bold text-slate-700 shrink-0">{t.print.rangeLabel}</label>
        <div className="flex items-center gap-2 flex-1">
          <input
            type="text"
            value={rangeInput}
            onChange={(e) => setRangeInput(e.target.value)}
            placeholder={t.print.rangePlaceholder}
            className="flex-1 min-w-0 h-10 bg-white border border-slate-200 rounded-xl px-3 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none"
          />
          <Button type="submit" variant="secondary" size="sm" className="h-10 px-4">
            {t.print.rangeApply}
          </Button>
        </div>
      </form>
      {rangeError && <p className="text-xs font-semibold text-rose-600">{rangeError}</p>}

      {/* Thumbnail Strip */}
      {doc.previews.length > 1 && (
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            {t.print.thumbnailsLabel} ({doc.previews.length})
          </p>
          <div className="flex gap-2.5 overflow-x-auto pb-2 snap-x">
            {doc.previews.map((page) => {
              const isSelected = selectedSet.has(page.pageNumber)
              const isViewing = page.pageNumber === currentPage
              const isBlank = blankSet.has(page.pageNumber)

              return (
                <div
                  key={page.pageNumber}
                  className={`relative shrink-0 w-[78px] sm:w-[88px] rounded-xl overflow-hidden border-2 bg-white transition-all snap-start ${
                    isViewing
                      ? 'border-blue-600 ring-2 ring-blue-200'
                      : isSelected
                        ? 'border-blue-300'
                        : 'border-slate-200 opacity-55'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setCurrentPage(page.pageNumber)}
                    className="block w-full cursor-pointer"
                  >
                    <div className="aspect-[3/4] bg-slate-50 p-1">
                      <img
                        src={page.dataUrl}
                        alt={`Thumbnail ${page.pageNumber}`}
                        className={`w-full h-full object-contain bg-white rounded-sm ${
                          doc.config?.colorMode === 'bw' ? 'grayscale' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isBlank && (
                    <span
                      className="absolute top-1 left-1 w-4 h-4 rounded-full bg-amber-400 text-amber-950 flex items-center justify-center"
                      title={t.print.blankBadge}
                    >
                      <AlertTriangle className="w-2.5 h-2.5" />
                    </span>
                  )}

                  <div className="px-1.5 py-1 border-t border-slate-100 flex items-center justify-between bg-white">
                    <span className="text-[10px] font-bold text-slate-700">{page.pageNumber}</span>
                    <button
                      type="button"
                      onClick={() => togglePage(page.pageNumber)}
                      aria-label={`Toggle page ${page.pageNumber}`}
                      className={`w-4 h-4 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-200 text-transparent'
                      }`}
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {doc.truncated && (
        <p className="text-xs text-slate-500">
          Showing first {doc.previews.length} previews for speed. Range selection applies to all{' '}
          {totalPages} pages.
        </p>
      )}
    </div>
  )
}
