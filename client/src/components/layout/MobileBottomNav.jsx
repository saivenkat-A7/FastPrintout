import { motion } from 'framer-motion'
import { Home, PackageSearch, Printer, Sparkles, User } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useApp } from '../../context/AppContext'
import { useLanguage } from '../../context/LanguageContext'

export function MobileBottomNav() {
  const { t } = useLanguage()
  const { setChatOpen, chatOpen } = useApp()

  const items = [
    { type: 'link', to: '/', label: t.nav.home, icon: Home, end: true },
    { type: 'link', to: '/print', label: t.nav.print, icon: Printer, featured: true },
    { type: 'link', to: '/track', label: t.nav.orders, icon: PackageSearch },
    { type: 'button', label: t.nav.aiHelp, icon: Sparkles, onClick: () => setChatOpen((o) => !o), active: chatOpen },
    { type: 'link', to: '/account', label: t.nav.account, icon: User },
  ]

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200/90 pb-safe px-2 pt-1.5 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.12)]"
      aria-label="Mobile navigation"
    >
      <div className="grid grid-cols-5 items-end max-w-md mx-auto">
        {items.map((item) => {
          const Icon = item.icon

          if (item.type === 'button') {
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-semibold transition-colors cursor-pointer ${
                  item.active ? 'text-blue-700' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5 mb-0.5" />
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            )
          }

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-semibold transition-colors ${
                  item.featured
                    ? 'text-blue-700'
                    : isActive
                      ? 'text-blue-700'
                      : 'text-slate-500'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {item.featured ? (
                    <motion.div
                      whileTap={{ scale: 0.92 }}
                      className={`-mt-6 mb-1 w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-600/30 border-4 border-white ${
                        isActive ? 'bg-blue-700 text-white' : 'bg-blue-600 text-white'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </motion.div>
                  ) : (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="mobile-tab-dot"
                          className="absolute top-0.5 w-6 h-0.5 rounded-full bg-blue-600"
                        />
                      )}
                      <Icon className="w-5 h-5 mb-0.5" />
                    </>
                  )}
                  <span className="truncate max-w-full">{item.label}</span>
                </>
              )}
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}
