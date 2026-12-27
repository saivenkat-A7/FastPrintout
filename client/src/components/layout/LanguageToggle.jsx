import { motion } from 'framer-motion'
import { Globe } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

export function LanguageToggle({ compact = false }) {
  const { lang, setLang } = useLanguage()

  return (
    <div
      className="relative inline-flex items-center p-1 rounded-full bg-slate-100 border border-slate-200/90"
      role="group"
      aria-label="Language switch"
    >
      {!compact && <Globe className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-1 hidden sm:block" />}
      {[
        { code: 'en', label: 'EN' },
        { code: 'te', label: 'తెలుగు' },
      ].map((opt) => {
        const active = lang === opt.code
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLang(opt.code)}
            aria-pressed={active}
            className={`relative z-10 px-2.5 py-1 text-xs font-bold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {active && (
              <motion.span
                layoutId={compact ? 'lang-pill-footer' : 'lang-pill-nav'}
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                className="absolute inset-0 bg-blue-600 rounded-full -z-10 shadow-xs"
              />
            )}
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}
