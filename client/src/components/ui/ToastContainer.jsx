import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'

export function ToastContainer() {
  const { toasts, dismissToast } = useApp()

  return (
    <div
      className="fixed top-20 right-4 z-[70] flex flex-col gap-2.5 max-w-sm w-[calc(100%-2rem)] pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const isError = toast.type === 'error'
          const isInfo = toast.type === 'info'
          const Icon = isError ? AlertCircle : isInfo ? Info : CheckCircle2
          const colorCls = isError
            ? 'bg-white border-rose-200 text-rose-800'
            : isInfo
              ? 'bg-white border-sky-200 text-sky-900'
              : 'bg-white border-blue-200 text-blue-900'
          const iconCls = isError
            ? 'text-rose-500'
            : isInfo
              ? 'text-sky-500'
              : 'text-blue-600'

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 40, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 30, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-2xl border px-4 py-3 shadow-lg shadow-slate-900/8 ${colorCls}`}
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconCls}`} />
              <p className="text-xs sm:text-sm font-medium flex-1 leading-snug">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-slate-400 hover:text-slate-700 p-0.5 rounded-md cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
