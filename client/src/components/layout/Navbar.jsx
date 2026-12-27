import { motion } from 'framer-motion'
import { ShieldCheck, User } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { useApp } from '../../context/AppContext'
import { useLanguage } from '../../context/LanguageContext'
import { BrandLogo } from '../ui/BrandLogo'
import { LanguageToggle } from './LanguageToggle'

export function Navbar() {
  const { t } = useLanguage()
  const { user, isAdmin, loginPortal } = useApp()
  const signedInAsAdmin = Boolean(user && isAdmin && loginPortal === 'admin')
  const signedInAsCustomer = Boolean(user && !signedInAsAdmin)

  const links = [
    { to: '/', label: t.nav.home, end: true },
    { to: '/print', label: t.nav.print },
    { to: '/location', label: t.print.pickup.split(' ')[0] === 'Store' ? 'Location' : 'లొకేషన్' },
    { to: '/track', label: t.nav.track },
    { to: '/#pricing', label: t.nav.pricing, hash: true },
  ]

  return (
    <header className="sticky top-0 z-50 glass-nav border-b border-slate-200/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2.5 group shrink-0">
          <motion.div
            whileHover={{ rotate: -4, scale: 1.05 }}
            transition={{ type: 'spring', stiffness: 400, damping: 20 }}
            className="shrink-0 drop-shadow-xs"
          >
            <BrandLogo size={38} />
          </motion.div>
          <div className="leading-tight">
            <span className="font-display font-extrabold text-base sm:text-lg text-slate-900 tracking-tight block">
              {t.brand.name}
            </span>
            <span className="text-[10px] font-semibold text-blue-700 hidden sm:block -mt-0.5">
              {t.brand.tagline}
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
          {links.map((item) =>
            item.hash ? (
              <a
                key={item.to}
                href={item.to}
                className="px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:text-blue-700 hover:bg-blue-50/70 transition-colors"
              >
                {item.label}
              </a>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors ${
                    isActive
                      ? 'text-blue-700 bg-blue-50'
                      : 'text-slate-600 hover:text-blue-700 hover:bg-blue-50/60'
                  }`
                }
              >
                {item.label}
              </NavLink>
            )
          )}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <LanguageToggle />

          {/* Show Admin button when logged out OR when signed in via Admin portal */}
          {!signedInAsCustomer && (
            <Link
              to="/admin"
              className={`hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
                signedInAsAdmin
                  ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700 shadow-xs shadow-blue-600/25'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300 hover:text-blue-700'
              }`}
              title={t.nav.admin}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t.nav.admin}</span>
            </Link>
          )}

          {/* Show User/Sign-In button when logged out OR when signed in via Customer portal */}
          {!signedInAsAdmin && (
            <Link
              to="/account"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-xs shadow-blue-600/25 transition-colors"
            >
              <User className="w-3.5 h-3.5" />
              <span>{user ? user.name.split(' ')[0] : t.nav.login}</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
