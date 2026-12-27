import { Clock, Mail, MapPin, Phone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../context/LanguageContext'
import { BrandLogo } from '../ui/BrandLogo'
import { LanguageToggle } from './LanguageToggle'

export function Footer() {
  const { t } = useLanguage()

  return (
    <footer className="bg-slate-950 text-slate-300 pt-14 pb-28 md:pb-12 border-t border-blue-950">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pb-10 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2.5 mb-4">
              <BrandLogo size={38} className="shrink-0" />
              <span className="font-display font-extrabold text-lg text-white">
                {t.brand.name}
              </span>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed max-w-xs">{t.footer.desc}</p>
            <div className="mt-5">
              <LanguageToggle compact />
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4">
              {t.footer.quickLinks}
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/print" className="hover:text-blue-400 transition-colors">
                  {t.nav.print}
                </Link>
              </li>
              <li>
                <Link to="/location" className="hover:text-blue-400 transition-colors">
                  {t.print.pickup.split(' ')[0] === 'Store' ? 'Location & Delivery' : 'లొకేషన్ & డెలివరీ'}
                </Link>
              </li>
              <li>
                <Link to="/track" className="hover:text-blue-400 transition-colors">
                  {t.nav.track}
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-blue-400 transition-colors">
                  {t.nav.account}
                </Link>
              </li>
              <li>
                <Link to="/admin" className="hover:text-blue-400 transition-colors">
                  {t.nav.admin}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4">
              {t.footer.contact}
            </h3>
            <ul className="space-y-3 text-sm text-slate-400">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span>{t.footer.location}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-blue-400 shrink-0" />
                <span>{t.footer.hours}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-blue-400 shrink-0" />
                <span>{t.footer.phone}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-blue-400 shrink-0" />
                <span>{t.footer.email}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} {t.footer.rights}</p>
          <p className="text-blue-500/80 font-medium">English & తెలుగు • Privacy-First</p>
        </div>
      </div>
    </footer>
  )
}
