import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { useLanguage } from '../../context/LanguageContext'
import { Button } from '../ui/Button'

const MAX_BYTES = 25 * 1024 * 1024
const ACCEPTED_MIME = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']

function formatBytes(bytes) {
  if (!bytes) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function validateFile(file, t) {
  if (!file || file.size === 0) return t.print.invalidFile
  const validExt = /\.(pdf|jpe?g|png)$/i.test(file.name)
  const validType = ACCEPTED_MIME.includes(file.type) || validExt
  if (!validType) return t.print.fileTypeError
  if (file.size > MAX_BYTES) return t.print.fileSizeError
  return null
}

export function FileUploader({
  documents,
  activeDocId,
  onSelectDoc,
  onAddFiles,
  onReplaceFile,
  onRemoveDoc,
  onLoadSample,
  onError,
}) {
  const { t } = useLanguage()
  const addInputRef = useRef(null)
  const replaceInputRef = useRef(null)
  const replaceTargetRef = useRef(null)
  const [dragOver, setDragOver] = useState(false)

  const handleIncomingFiles = (fileList) => {
    const incoming = Array.from(fileList || [])
    if (!incoming.length) return

    const valid = []
    for (const file of incoming) {
      const err = validateFile(file, t)
      if (err) {
        onError?.(`${file.name}: ${err}`)
      } else {
        valid.push(file)
      }
    }
    if (valid.length > 0) {
      onAddFiles?.(valid)
    }
  }

  const triggerReplace = (docId) => {
    replaceTargetRef.current = docId
    replaceInputRef.current?.click()
  }

  return (
    <div className="space-y-4">
      {/* Hidden Inputs */}
      <input
        ref={addInputRef}
        type="file"
        multiple
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        className="hidden"
        onChange={(e) => {
          handleIncomingFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          const targetId = replaceTargetRef.current
          if (file && targetId) {
            const err = validateFile(file, t)
            if (err) {
              onError?.(`${file.name}: ${err}`)
            } else {
              onReplaceFile?.(targetId, file)
            }
          }
          e.target.value = ''
          replaceTargetRef.current = null
        }}
      />

      {/* Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          handleIncomingFiles(e.dataTransfer.files)
        }}
        className={`relative rounded-2xl border-2 border-dashed transition-all p-5 sm:p-7 text-center ${
          dragOver
            ? 'border-blue-500 bg-blue-50/90 scale-[1.01]'
            : 'border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/30'
        }`}
      >
        <div className="flex flex-col items-center">
          <motion.div
            animate={{ y: dragOver ? -4 : 0 }}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center mb-3"
          >
            <UploadCloud className="w-6 h-6 sm:w-7 sm:h-7" />
          </motion.div>
          <p className="text-sm sm:text-lg font-bold text-slate-900">{t.print.dropTitle}</p>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            PDF, JPG, PNG • Max 25 MB
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              size="md"
              className="min-h-[44px]"
              onClick={() => addInputRef.current?.click()}
            >
              {documents.length > 0 ? <Plus className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
              {documents.length > 0 ? t.print.addMoreFiles : t.print.browse}
            </Button>
            {documents.length === 0 && (
              <Button
                variant="secondary"
                size="md"
                className="min-h-[44px]"
                onClick={onLoadSample}
              >
                <Sparkles className="w-4 h-4" />
                {t.print.demoSampleBtn}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Uploaded Documents List */}
      {documents.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-2">{t.print.emptyQueue}</p>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {t.print.uploadedDocs} ({documents.length})
            </span>
          </div>

          <AnimatePresence initial={false}>
            {documents.map((doc) => {
              const isActive = doc.id === activeDocId
              const isBusy = doc.status === 'processing'
              const isError = doc.status === 'error'
              return (
                <motion.div
                  key={doc.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  className={`rounded-2xl border-2 p-3 sm:p-3.5 transition-all bg-white ${
                    isActive
                      ? 'border-blue-500 shadow-sm shadow-blue-600/10'
                      : 'border-slate-200/90 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-start sm:items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectDoc?.(doc.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isError
                            ? 'bg-rose-50 text-rose-600'
                            : isActive
                              ? 'bg-blue-600 text-white'
                              : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : isError ? (
                          <AlertCircle className="w-5 h-5" />
                        ) : doc.isImage ? (
                          <ImageIcon className="w-5 h-5" />
                        ) : (
                          <FileText className="w-5 h-5" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                            {doc.name}
                          </p>
                          {isActive && (
                            <span className="shrink-0 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                              {t.print.activeDocBadge}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
                          <span>{formatBytes(doc.size)}</span>
                          <span>•</span>
                          <span className="font-semibold text-blue-700">
                            {doc.totalPages} {t.print.pagesWord}
                          </span>
                          <span>•</span>
                          {isBusy ? (
                            <span className="text-amber-700 font-semibold">
                              {t.print.uploadProgress} {doc.progress}%
                            </span>
                          ) : isError ? (
                            <span className="text-rose-600 font-semibold">
                              {doc.error || t.print.uploadError}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-blue-700 font-semibold">
                              <CheckCircle2 className="w-3 h-3" />
                              {t.print.uploadReady}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => triggerReplace(doc.id)}
                        aria-label={t.print.replaceFile}
                        title={t.print.replaceFile}
                        className="w-9 h-9 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50 text-slate-600 hover:text-blue-700 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveDoc?.(doc.id)}
                        aria-label={t.print.removeFile}
                        title={t.print.removeFile}
                        className="w-9 h-9 rounded-xl border border-slate-200 hover:border-rose-300 hover:bg-rose-50 text-slate-600 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  {isBusy && (
                    <div className="mt-2.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(8, doc.progress || 0)}%` }}
                        transition={{ duration: 0.25 }}
                        className="h-full rounded-full bg-blue-600"
                      />
                    </div>
                  )}
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
