import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  FileSearch,
  Globe2,
  Lock,
  MapPin,
  Printer,
  ScanText,
  ShieldCheck,
  Sparkles,
  Truck,
  Upload,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageTransition, Reveal, SectionHeader } from '../components/ui/MotionPrimitives'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { useApp } from '../context/AppContext'
import { useLanguage } from '../context/LanguageContext'
import { formatINR } from '../utils/format'
import { calculatePrintPrice } from '../utils/pricing'

const STEP_ICONS = [Upload, FileSearch, Calculator, Truck]
const FEATURE_ICONS = [FileSearch, ScanText, Calculator, Globe2, MapPin, ShieldCheck]

export function HomePage() {
  const { t } = useLanguage()
  const { setPrintPreset, pricingConfig } = useApp()
  const navigate = useNavigate()

  // Hero interactive preview mode toggle
  const [heroColor, setHeroColor] = useState('bw')

  // Quick Estimator state
  const [estPages, setEstPages] = useState(12)
  const [estCopies, setEstCopies] = useState(1)
  const [estColor, setEstColor] = useState('bw')
  const [estSide, setEstSide] = useState('double')
  const [estSize, setEstSize] = useState('A4')

  const estResult = calculatePrintPrice(
    {
      pageCount: estPages,
      copies: estCopies,
      colorMode: estColor,
      printSide: estSide,
      paperSize: estSize,
    },
    pricingConfig
  )

  const heroEstimateBw = calculatePrintPrice(
    { pageCount: 12, colorMode: 'bw', paperSize: 'A4', printSide: 'double', copies: 1 },
    pricingConfig
  ).total
  const heroEstimateColor = calculatePrintPrice(
    { pageCount: 12, colorMode: 'color', paperSize: 'A4', printSide: 'double', copies: 1 },
    pricingConfig
  ).total

  // FAQ accordion state
  const [openFaq, setOpenFaq] = useState(0)

  const handleOpenStudioWithPreset = () => {
    setPrintPreset({
      colorMode: estColor,
      paperSize: estSize,
      printSide: estSide,
      copies: estCopies,
    })
    navigate('/print')
  }

  return (
    <PageTransition>
      {/* HERO */}
      <section className="relative overflow-hidden bg-gradient-to-b from-blue-50/70 via-white to-white pt-10 pb-16 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28">
        <div className="absolute inset-0 bg-print-grid [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_80%)] pointer-events-none" />
        <div className="absolute -top-24 right-0 w-96 h-96 rounded-full bg-blue-200/35 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 -left-20 w-72 h-72 rounded-full bg-sky-100/50 blur-3xl pointer-events-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Copy Column */}
          <div className="lg:col-span-7 text-center lg:text-left">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-blue-200 shadow-xs text-xs font-bold text-blue-800 mb-6"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>{t.hero.pill}</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.06 }}
              className="font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-extrabold text-slate-900 tracking-tight leading-[1.12]"
            >
              {t.hero.titleStart}{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500">
                {t.hero.titleHighlight}
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.14 }}
              className="mt-5 text-base sm:text-lg text-slate-600 max-w-2xl mx-auto lg:mx-0 leading-relaxed"
            >
              {t.hero.subtitle}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.22 }}
              className="mt-8 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3"
            >
              <Link to="/print" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto">
                  <Printer className="w-5 h-5" />
                  {t.hero.ctaPrimary}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/track" className="w-full sm:w-auto">
                <Button variant="outline" size="lg" className="w-full sm:w-auto">
                  {t.hero.ctaSecondary}
                </Button>
              </Link>
            </motion.div>

            {/* Trust Strip */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.36 }}
              className="mt-8 flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2.5 text-xs font-semibold text-slate-600"
            >
              {t.hero.trust.map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                  {item}
                </span>
              ))}
            </motion.div>
          </div>

          {/* Interactive Animated Document Mockup Column */}
          <div className="lg:col-span-5 relative flex items-center justify-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
              className="relative w-full max-w-sm"
            >
              {/* Back Paper Sheet */}
              <motion.div
                animate={{ rotate: [-5, -3.5, -5] }}
                transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute inset-0 bg-blue-100/80 border border-blue-200 rounded-3xl translate-x-3 translate-y-3"
              />

              {/* Main Interactive Document Card */}
              <div className="relative bg-white rounded-3xl border border-slate-200/90 paper-shadow overflow-hidden p-5">
                {/* Top Mock Toolbar */}
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                    <span className="text-xs font-bold text-slate-800 truncate">
                      Semester_Notes.pdf
                    </span>
                  </div>
                  <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200">
                    {['bw', 'color'].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setHeroColor(m)}
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-md transition-colors cursor-pointer ${
                          heroColor === m
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {m === 'bw' ? t.hero.mock.bw : t.hero.mock.color}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Simulated Document Surface with Scan Beam */}
                <div className="relative rounded-2xl border border-slate-200 bg-slate-50/80 p-4 overflow-hidden h-[228px]">
                  {/* Animated OCR scan beam */}
                  <div className="absolute left-0 right-0 top-0 h-1 bg-gradient-to-r from-transparent via-blue-500 to-transparent shadow-[0_0_16px_4px_rgba(59,130,246,0.35)] animate-scan-beam pointer-events-none z-10" />

                  <div
                    className={`h-14 rounded-xl mb-3 p-3 flex flex-col justify-center transition-colors duration-300 ${
                      heroColor === 'color'
                        ? 'bg-gradient-to-r from-blue-600 via-sky-500 to-sky-500 text-white'
                        : 'bg-slate-800 text-white'
                    }`}
                  >
                    <div className="h-2.5 w-32 bg-white/90 rounded-full mb-1.5" />
                    <div className="h-1.5 w-20 bg-white/60 rounded-full" />
                  </div>

                  <div className="space-y-2 mb-4">
                    <div className="h-2 w-full bg-slate-200 rounded-full" />
                    <div className="h-2 w-5/6 bg-slate-200 rounded-full" />
                    <div className="h-2 w-2/3 bg-slate-200 rounded-full" />
                  </div>

                  <div className="grid grid-cols-5 gap-2 items-end h-16 px-2 pt-2 bg-white rounded-xl border border-slate-100">
                    {[42, 70, 52, 92, 64].map((h, i) => (
                      <motion.div
                        key={i}
                        animate={{ height: `${h}%` }}
                        transition={{ duration: 0.45, delay: i * 0.05 }}
                        className={`rounded-t-md transition-colors duration-300 ${
                          heroColor === 'color'
                            ? ['bg-blue-500', 'bg-sky-500', 'bg-amber-400', 'bg-sky-500', 'bg-blue-600'][i]
                            : ['bg-slate-700', 'bg-slate-500', 'bg-slate-600', 'bg-slate-800', 'bg-slate-400'][i]
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Bottom Price Summary Strip */}
                <div className="mt-4 flex items-center justify-between pt-3 border-t border-slate-100">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500">
                      {t.hero.mock.pages}
                    </p>
                    <p className="text-xs font-bold text-blue-700 flex items-center gap-1 mt-0.5">
                      <Lock className="w-3 h-3" />
                      {t.hero.mock.readyIn}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      {t.hero.mock.liveEstimate}
                    </p>
                    <motion.p
                      key={heroColor}
                      initial={{ scale: 0.9, opacity: 0.5 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="font-display text-2xl font-extrabold text-blue-700"
                    >
                      {formatINR(heroColor === 'bw' ? heroEstimateBw : heroEstimateColor)}
                    </motion.p>
                  </div>
                </div>
              </div>

              {/* Floating AI Scan Badge */}
              <motion.div
                animate={{ y: [0, -6, 0] }}
                transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
                className="hidden sm:flex items-center gap-2 bg-white border border-blue-200 rounded-2xl px-3.5 py-2 shadow-lg shadow-blue-900/10 absolute -top-4 -left-8"
              >
                <span className="w-7 h-7 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <ScanText className="w-4 h-4" />
                </span>
                <span className="text-xs font-bold text-slate-800">{t.hero.mock.scanning}</span>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="py-16 sm:py-22 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeader eyebrow={t.steps.eyebrow} title={t.steps.title} />

          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {t.steps.items.map((item, idx) => {
              const Icon = STEP_ICONS[idx]
              return (
                <Reveal key={item.step} delay={idx * 0.08}>
                  <Card className="h-full hover:border-blue-300 transition-colors group">
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white transition-colors flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="font-display text-2xl font-extrabold text-blue-200 group-hover:text-blue-300 transition-colors">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-base text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                  </Card>
                </Reveal>
              )
            })}
          </div>
        </div>
      </section>

      {/* QUICK PRICE ESTIMATOR */}
      <section className="py-14 sm:py-20 bg-blue-950 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-dot-matrix opacity-20 pointer-events-none" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal className="bg-white/6 backdrop-blur-xs border border-white/12 rounded-3xl p-6 sm:p-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-5">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-300">
                    {t.estimator.eyebrow}
                  </span>
                  <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-white">
                    {t.estimator.title}
                  </h2>
                  <p className="mt-2 text-sm text-blue-100/80">{t.estimator.subtitle}</p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white/10 rounded-2xl p-3">
                    <label className="text-[11px] font-semibold text-blue-200 block mb-1">
                      {t.estimator.pages}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={estPages}
                      onChange={(e) => setEstPages(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full bg-transparent text-xl font-extrabold text-white outline-none"
                    />
                  </div>
                  <div className="bg-white/10 rounded-2xl p-3">
                    <label className="text-[11px] font-semibold text-blue-200 block mb-1">
                      {t.estimator.copies}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={estCopies}
                      onChange={(e) => setEstCopies(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full bg-transparent text-xl font-extrabold text-white outline-none"
                    />
                  </div>
                  <div className="bg-white/10 rounded-2xl p-3">
                    <label className="text-[11px] font-semibold text-blue-200 block mb-1">
                      {t.print.paperSize}
                    </label>
                    <select
                      value={estSize}
                      onChange={(e) => setEstSize(e.target.value)}
                      className="w-full bg-transparent text-base font-bold text-white outline-none cursor-pointer"
                    >
                      <option value="A4" className="text-slate-900">A4</option>
                      <option value="A3" className="text-slate-900">A3</option>
                      <option value="Legal" className="text-slate-900">Legal</option>
                    </select>
                  </div>
                  <div className="bg-white/10 rounded-2xl p-3">
                    <label className="text-[11px] font-semibold text-blue-200 block mb-1">
                      {t.print.colorMode}
                    </label>
                    <select
                      value={estColor}
                      onChange={(e) => setEstColor(e.target.value)}
                      className="w-full bg-transparent text-base font-bold text-white outline-none cursor-pointer"
                    >
                      <option value="bw" className="text-slate-900">{t.hero.mock.bw}</option>
                      <option value="color" className="text-slate-900">{t.hero.mock.color}</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {['single', 'double'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setEstSide(s)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        estSide === s
                          ? 'bg-blue-600 text-white'
                          : 'bg-white/10 text-blue-100 hover:bg-white/20'
                      }`}
                    >
                      {s === 'single' ? t.print.singleSide : t.print.doubleSide}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 bg-white text-slate-900 rounded-2xl p-6 text-center shadow-xl">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t.estimator.totalLabel}
                </p>
                <motion.p
                  key={estResult.total}
                  initial={{ scale: 0.92, color: '#2563eb' }}
                  animate={{ scale: 1, color: '#1e40af' }}
                  className="font-display text-5xl font-extrabold mt-2 tracking-tight"
                >
                  {formatINR(estResult.total)}
                </motion.p>
                {estResult.duplexSavings > 0 ? (
                  <p className="mt-2 inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">
                    {t.print.duplexDiscount}: {formatINR(estResult.duplexSavings)}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">{t.estimator.perSheet}</p>
                )}

                <Button size="lg" className="w-full mt-5" onClick={handleOpenStudioWithPreset}>
                  {t.estimator.openStudio}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* FEATURES BENTO */}
      <section className="py-16 sm:py-22 bg-slate-50/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeader eyebrow={t.features.eyebrow} title={t.features.title} />

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {t.features.items.map((item, idx) => {
              const Icon = FEATURE_ICONS[idx]
              return (
                <Reveal key={item.title} delay={idx * 0.05}>
                  <Card className="h-full hover:shadow-md hover:border-blue-200 transition-all">
                    <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center mb-4">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-display font-bold text-lg text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                  </Card>
                </Reveal>
              )
            })}
          </div>
        </div>
      </section>

      {/* PRICING RATE CARD */}
      <section id="pricing" className="py-16 sm:py-22 bg-white scroll-mt-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow={t.pricing.eyebrow}
            title={t.pricing.title}
            subtitle={t.pricing.subtitle}
          />

          <Reveal className="mt-10 overflow-x-auto rounded-2xl border border-slate-200 shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="bg-blue-50/80 text-blue-950 border-b border-blue-100">
                <tr>
                  {t.pricing.tableHeaders.map((head) => (
                    <th key={head} className="px-5 py-4 font-bold whitespace-nowrap">
                      {head}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {Object.entries(pricingConfig.paperRates).map(([size, row]) => (
                  <tr key={size} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-4 font-display font-extrabold text-slate-900">{size}</td>
                    <td className="px-5 py-4 font-semibold text-slate-700">{formatINR(row.bw.single)}</td>
                    <td className="px-5 py-4 font-bold text-blue-700">{formatINR(row.bw.double)}</td>
                    <td className="px-5 py-4 font-semibold text-slate-700">{formatINR(row.color.single)}</td>
                    <td className="px-5 py-4 font-bold text-blue-700">{formatINR(row.color.double)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
            <Reveal delay={0.05}>
              <Card>
                <h3 className="font-display font-bold text-base text-slate-900 mb-3">
                  {t.pricing.bindingTitle}
                </h3>
                <ul className="space-y-2.5 text-sm">
                  {['staple', 'spiral', 'softcover'].map((key) => (
                    <li key={key} className="flex items-center justify-between text-slate-700">
                      <span>{t.print.bindings[key]}</span>
                      <span className="font-bold text-blue-700">
                        {formatINR(pricingConfig.bindingFees[key])}{' '}
                        <span className="text-xs font-normal text-slate-400">
                          {t.pricing.perDoc}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </Reveal>

            <Reveal delay={0.1}>
              <Card>
                <h3 className="font-display font-bold text-base text-slate-900 mb-3">
                  {t.pricing.deliveryTitle}
                </h3>
                <ul className="space-y-3 text-sm">
                  <li className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-slate-900">{t.print.pickup}</p>
                      <p className="text-xs text-slate-500">{t.pricing.pickupDesc}</p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-extrabold border border-blue-200 shrink-0">
                      {t.pricing.free}
                    </span>
                  </li>
                  <li className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-slate-900">{t.print.delivery}</p>
                      <p className="text-xs text-slate-500">{t.pricing.deliveryDesc}</p>
                    </div>
                    <span className="text-xs font-bold text-slate-800 shrink-0">
                      {formatINR(pricingConfig.deliveryFees.near)} –{' '}
                      {formatINR(pricingConfig.deliveryFees.far)}
                    </span>
                  </li>
                </ul>
              </Card>
            </Reveal>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-16 sm:py-22 bg-slate-50/70">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeader eyebrow={t.faq.eyebrow} title={t.faq.title} />

          <div className="mt-10 space-y-3">
            {t.faq.items.map((item, idx) => {
              const isOpen = openFaq === idx
              return (
                <div
                  key={item.q}
                  className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-blue-50/40 transition-colors"
                    aria-expanded={isOpen}
                  >
                    <span className="font-display font-bold text-sm sm:text-base text-slate-900">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-blue-600 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </PageTransition>
  )
}
