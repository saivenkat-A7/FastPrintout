import { ArrowLeft, FileSearch, Printer } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { Button } from '../components/ui/Button'
import { PageTransition } from '../components/ui/MotionPrimitives'

export function NotFoundPage() {
  const { lang } = useLanguage()
  const isTe = lang === 'te'

  return (
    <PageTransition className="min-h-[65vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-8 text-center shadow-sm space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
          <FileSearch className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-widest text-blue-600">
            404 — {isTe ? 'పేజీ కనుగొనబడలేదు' : 'Page Not Found'}
          </p>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">
            {isTe ? 'మీరు వెతుకుతున్న పేజీ లేదు' : 'We could not find that page'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isTe
              ? 'లింక్ తప్పుగా ఉండవచ్చు లేదా పేజీ మార్చబడి ఉండవచ్చు. దయచేసి హోమ్ పేజీకి వెళ్లి కొనసాగండి.'
              : 'The link may be mistyped or moved. Return to the home page or jump straight to printing your documents.'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
          <Link to="/">
            <Button variant="outline" className="w-full sm:w-auto">
              <ArrowLeft className="w-4 h-4" />
              {isTe ? 'హోమ్‌కు వెళ్ళండి' : 'Back to Home'}
            </Button>
          </Link>
          <Link to="/print">
            <Button className="w-full sm:w-auto">
              <Printer className="w-4 h-4" />
              {isTe ? 'ఇప్పుడే ప్రింట్ చేయండి' : 'Print Now'}
            </Button>
          </Link>
        </div>
      </div>
    </PageTransition>
  )
}
