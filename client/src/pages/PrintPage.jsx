import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  PackageSearch,
  RotateCcw,
  SlidersHorizontal,
  Truck,
  UploadCloud,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LocationPicker } from '../components/maps/LocationPicker'
import { AiScannerPanel } from '../components/print/AiScannerPanel'
import { FileUploader } from '../components/print/FileUploader'
import { PdfPreviewPanel } from '../components/print/PdfPreviewPanel'
import { PriceSummaryCard } from '../components/print/PriceSummaryCard'
import { PrintConfigPanel } from '../components/print/PrintConfigPanel'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { PageTransition } from '../components/ui/MotionPrimitives'
import { useApp } from '../context/AppContext'
import { useLanguage } from '../context/LanguageContext'
import { documentsApi } from '../services/api'
import { runLocalDocumentScan } from '../utils/documentScanner'
import { formatINR } from '../utils/format'
import {
  extractPdfThumbnails,
  generateSampleDocumentPreviews,
  renderHighResPdfPage,
} from '../utils/pdfUtils'
import { calculateBatchPrice } from '../utils/pricing'

const DEFAULT_DOC_CONFIG = {
  colorMode: 'bw',
  paperSize: 'A4',
  printSide: 'double',
  orientation: 'portrait',
  copies: 1,
  binding: 'none',
  notes: '',
}

function makeDocId() {
  return `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function PrintPage() {
  const { t, lang } = useLanguage()
  const navigate = useNavigate()
  const { user, placeOrder, addToast, pricingConfig, shopSettings, printPreset, setPrintPreset, backendLive } = useApp()

  // Store raw PDF ArrayBuffers & File objects outside React state keyed by document id
  const pdfBuffersRef = useRef(new Map())
  const rawFilesRef = useRef(new Map())

  const [documents, setDocuments] = useState([])
  const [activeDocId, setActiveDocId] = useState(null)
  const [fulfillment, setFulfillment] = useState('pickup')
  const [deliveryZone, setDeliveryZone] = useState('near')
  const [pickupSlot, setPickupSlot] = useState(shopSettings?.pickup_slots?.[0] || 'ASAP (15-30 min)')
  const [deliveryPosition, setDeliveryPosition] = useState({
    lat: shopSettings?.latitude ?? 17.349,
    lng: shopSettings?.longitude ?? 82.556,
  })
  const [locationConfirmed, setLocationConfirmed] = useState(false)
  const [savedAddressId, setSavedAddressId] = useState(null)
  const [addressForm, setAddressForm] = useState({
    houseNumber: '',
    village: '',
    district: '',
    state: 'Andhra Pradesh',
    pinCode: '',
    landmark: '',
    deliveryInstructions: '',
  })

  const [customerName, setCustomerName] = useState(user?.name || '')
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '')

  const [scanningDocId, setScanningDocId] = useState(null)
  const [scanProgress, setScanProgress] = useState({ stage: 'inspecting', percent: 0 })

  // Mobile step-by-step workflow (1 = Upload & Preview, 2 = Print Settings, 3 = AI & Order)
  const [mobileStep, setMobileStep] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const [placedOrder, setPlacedOrder] = useState(null)

  const activeDoc = documents.find((d) => d.id === activeDocId) || documents[0] || null

  // Apply preset from Landing Quick Estimator or Account Reorder
  useEffect(() => {
    if (!printPreset) return
    if (printPreset.fulfillment) setFulfillment(printPreset.fulfillment)
    if (printPreset.deliveryZone) setDeliveryZone(printPreset.deliveryZone)
    if (activeDocId) {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === activeDocId
            ? {
                ...d,
                config: {
                  ...d.config,
                  colorMode: printPreset.colorMode ?? d.config.colorMode,
                  paperSize: printPreset.paperSize ?? d.config.paperSize,
                  printSide: printPreset.printSide ?? d.config.printSide,
                  copies: printPreset.copies ?? d.config.copies,
                  binding: printPreset.binding ?? d.config.binding,
                  orientation: printPreset.orientation ?? d.config.orientation,
                },
              }
            : d
        )
      )
      setPrintPreset(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [printPreset, activeDocId])

  const batchPricing = calculateBatchPrice(documents, fulfillment, deliveryZone, pricingConfig)

  const processSingleFile = async (docId, file) => {
    rawFilesRef.current.set(docId, file)
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)

    if (!isPdf) {
      // Real FileReader progress for JPG/PNG uploads
      await new Promise((resolve) => {
        const reader = new FileReader()
        reader.onprogress = (ev) => {
          if (ev.lengthComputable) {
            const pct = Math.min(92, Math.round((ev.loaded / ev.total) * 90))
            setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, progress: pct } : d)))
          }
        }
        reader.onload = () => {
          const dataUrl = reader.result
          const img = new Image()
          img.onload = () => {
            const orientation = img.naturalWidth > img.naturalHeight * 1.05 ? 'landscape' : 'portrait'
            pdfBuffersRef.current.delete(docId)
            setDocuments((prev) =>
              prev.map((d) =>
                d.id === docId
                  ? {
                      ...d,
                      name: file.name,
                      size: file.size,
                      type: file.type || 'image/jpeg',
                      isImage: true,
                      hasPdfBuffer: false,
                      totalPages: 1,
                      selectedPages: [1],
                      previews: [
                        {
                          pageNumber: 1,
                          dataUrl,
                          width: img.naturalWidth,
                          height: img.naturalHeight,
                          orientation,
                        },
                      ],
                      config: { ...d.config, orientation },
                      status: 'ready',
                      progress: 100,
                      error: '',
                      scanResult: null,
                      dismissedSuggestions: [],
                    }
                  : d
              )
            )
            resolve()
          }
          img.onerror = () => {
            setDocuments((prev) =>
              prev.map((d) =>
                d.id === docId
                  ? { ...d, status: 'error', progress: 0, error: t.print.invalidFile }
                  : d
              )
            )
            resolve()
          }
          img.src = dataUrl
        }
        reader.onerror = () => {
          setDocuments((prev) =>
            prev.map((d) =>
              d.id === docId
                ? { ...d, status: 'error', progress: 0, error: t.print.invalidFile }
                : d
            )
          )
          resolve()
        }
        reader.readAsDataURL(file)
      })
      return
    }

    // Real PDF parsing & page thumbnail rendering with PDF.js
    try {
      const result = await extractPdfThumbnails(file, {
        maxPreviewPages: 40,
        scale: 0.75,
        onProgress: (pct) => {
          setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, progress: pct } : d)))
        },
      })
      pdfBuffersRef.current.set(docId, result.buffer)
      const firstOrient = result.pages[0]?.orientation || 'portrait'
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                name: file.name,
                size: file.size,
                type: 'application/pdf',
                isImage: false,
                hasPdfBuffer: true,
                totalPages: result.numPages,
                selectedPages: Array.from({ length: result.numPages }, (_, i) => i + 1),
                previews: result.pages,
                truncated: result.truncated,
                config: { ...d.config, orientation: firstOrient },
                status: 'ready',
                progress: 100,
                error: '',
                scanResult: null,
                dismissedSuggestions: [],
              }
            : d
        )
      )
    } catch {
      pdfBuffersRef.current.delete(docId)
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                name: file.name,
                size: file.size,
                type: 'application/pdf',
                isImage: false,
                hasPdfBuffer: false,
                totalPages: 1,
                selectedPages: [1],
                previews: [],
                status: 'ready',
                progress: 100,
                error: t.print.pdfError,
                scanResult: null,
                dismissedSuggestions: [],
              }
            : d
        )
      )
    }
  }

  const handleAddFiles = async (files) => {
    const baseConfig = printPreset
      ? {
          ...DEFAULT_DOC_CONFIG,
          colorMode: printPreset.colorMode ?? DEFAULT_DOC_CONFIG.colorMode,
          paperSize: printPreset.paperSize ?? DEFAULT_DOC_CONFIG.paperSize,
          printSide: printPreset.printSide ?? DEFAULT_DOC_CONFIG.printSide,
          copies: printPreset.copies ?? DEFAULT_DOC_CONFIG.copies,
          binding: printPreset.binding ?? DEFAULT_DOC_CONFIG.binding,
        }
      : { ...DEFAULT_DOC_CONFIG }

    if (printPreset) setPrintPreset(null)

    const placeholders = files.map((file) => ({
      id: makeDocId(),
      name: file.name,
      size: file.size,
      type: file.type,
      isImage: !/\.pdf$/i.test(file.name) && file.type !== 'application/pdf',
      totalPages: 0,
      selectedPages: [],
      previews: [],
      truncated: false,
      config: { ...baseConfig },
      status: 'processing',
      progress: 4,
      error: '',
      scanResult: null,
      dismissedSuggestions: [],
    }))

    setDocuments((prev) => [...prev, ...placeholders])
    setActiveDocId(placeholders[0].id)

    for (let i = 0; i < files.length; i++) {
      await processSingleFile(placeholders[i].id, files[i])
    }
  }

  const handleReplaceFile = async (docId, file) => {
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === docId
          ? {
              ...d,
              name: file.name,
              size: file.size,
              status: 'processing',
              progress: 5,
              error: '',
              scanResult: null,
              dismissedSuggestions: [],
            }
          : d
      )
    )
    setActiveDocId(docId)
    await processSingleFile(docId, file)
  }

  const handleRemoveDoc = (docId) => {
    pdfBuffersRef.current.delete(docId)
    rawFilesRef.current.delete(docId)
    setDocuments((prev) => {
      const next = prev.filter((d) => d.id !== docId)
      if (activeDocId === docId) {
        setActiveDocId(next[0]?.id || null)
      }
      return next
    })
  }

  const handleLoadSample = () => {
    const id = makeDocId()
    const samplePages = generateSampleDocumentPreviews()
    const sampleDoc = {
      id,
      name: 'DBMS_Sample_Notes.pdf',
      size: 648000,
      type: 'application/pdf',
      isImage: false,
      totalPages: samplePages.length,
      selectedPages: samplePages.map((p) => p.pageNumber),
      previews: samplePages,
      truncated: false,
      config: {
        ...DEFAULT_DOC_CONFIG,
        ...(printPreset
          ? {
              colorMode: printPreset.colorMode ?? DEFAULT_DOC_CONFIG.colorMode,
              paperSize: printPreset.paperSize ?? DEFAULT_DOC_CONFIG.paperSize,
              printSide: printPreset.printSide ?? DEFAULT_DOC_CONFIG.printSide,
              copies: printPreset.copies ?? DEFAULT_DOC_CONFIG.copies,
            }
          : {}),
      },
      status: 'ready',
      progress: 100,
      error: '',
      scanResult: null,
      dismissedSuggestions: [],
    }
    if (printPreset) setPrintPreset(null)
    setDocuments((prev) => [...prev, sampleDoc])
    setActiveDocId(id)
  }

  const updateActiveDoc = (updater) => {
    if (!activeDoc) return
    setDocuments((prev) => prev.map((d) => (d.id === activeDoc.id ? updater(d) : d)))
  }

  const handleRequestHighRes = async (pageNumber, scale = 1.6) => {
    if (!activeDoc) return null
    const buffer = pdfBuffersRef.current.get(activeDoc.id)
    if (!buffer) return null
    try {
      return await renderHighResPdfPage(buffer, pageNumber, scale)
    } catch {
      return null
    }
  }

  const handleRunScan = async () => {
    if (!activeDoc) return
    const targetId = activeDoc.id
    setScanningDocId(targetId)
    setScanProgress({ stage: 'inspecting', percent: 5 })
    try {
      const scanResult = await runLocalDocumentScan({
        doc: activeDoc,
        pdfBuffer: pdfBuffersRef.current.get(targetId) || null,
        includeOcr: true,
        selectedOrientation: activeDoc.config.orientation,
        onProgress: setScanProgress,
      })
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === targetId ? { ...d, scanResult, dismissedSuggestions: [] } : d
        )
      )
      addToast(t.print.scanner.resultsTitle)
    } catch {
      addToast(t.print.uploadError, 'error')
    } finally {
      setScanningDocId(null)
    }
  }

  const handleDismissSuggestion = (suggestionId) => {
    updateActiveDoc((d) => ({
      ...d,
      dismissedSuggestions: [...(d.dismissedSuggestions || []), suggestionId],
    }))
  }

  const handleApplySuggestion = (suggestion) => {
    if (!activeDoc) return
    if (suggestion.actionType === 'deselect_pages') {
      const skip = new Set(suggestion.pages)
      updateActiveDoc((d) => ({
        ...d,
        selectedPages: d.selectedPages.filter((p) => !skip.has(p)),
        dismissedSuggestions: [...(d.dismissedSuggestions || []), suggestion.id],
      }))
    } else if (suggestion.actionType === 'set_orientation' && suggestion.suggestedOrientation) {
      updateActiveDoc((d) => ({
        ...d,
        config: { ...d.config, orientation: suggestion.suggestedOrientation },
        dismissedSuggestions: [...(d.dismissedSuggestions || []), suggestion.id],
      }))
    }
  }

  const handleApplyRecommendation = (rec) => {
    if (!activeDoc || !rec) return
    updateActiveDoc((d) => ({
      ...d,
      config: {
        ...d.config,
        colorMode: rec.colorMode ?? d.config.colorMode,
        paperSize: rec.paperSize ?? d.config.paperSize,
        printSide: rec.printSide ?? d.config.printSide,
        orientation: rec.orientation ?? d.config.orientation,
        binding: rec.binding ?? d.config.binding,
      },
    }))
    addToast(t.print.scanner.recApply)
  }

  const handlePlaceOrder = async () => {
    if (!user) {
      addToast(
        lang === 'te'
          ? 'ఆర్డర్ ఇవ్వడానికి దయచేసి సైన్ ఇన్ లేదా సైన్ అప్ చేయండి.'
          : 'Please sign in or create an account to place your order.',
        'info'
      )
      navigate('/account?next=/print')
      return
    }
    const readyDocs = documents.filter((d) => d.status === 'ready' && d.selectedPages.length > 0)
    if (readyDocs.length === 0 || !customerName.trim() || !customerPhone.trim()) {
      addToast(t.print.fillRequired, 'error')
      return
    }
    const composedAddress = [
      addressForm.houseNumber,
      addressForm.village,
      addressForm.district,
      addressForm.state,
      addressForm.pinCode,
      addressForm.landmark ? `(${addressForm.landmark})` : '',
    ]
      .filter(Boolean)
      .join(', ')

    if (
      fulfillment === 'delivery' &&
      (!addressForm.houseNumber.trim() ||
        !addressForm.village.trim() ||
        !addressForm.district.trim())
    ) {
      addToast(t.print.fillAddress, 'error')
      return
    }
    if (fulfillment === 'delivery' && addressForm.pinCode && !/^\d{6}$/.test(addressForm.pinCode)) {
      addToast('PIN code must be 6 digits.', 'error')
      return
    }

    setSubmitting(true)
    const primary = readyDocs[0]
    const orderFileName =
      readyDocs.length === 1 ? primary.name : `${primary.name} (+${readyDocs.length - 1} more)`
    const idempotencyKey = `qp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

    try {
      // Upload files to private Supabase Storage when backend is live
      const uploadedFileIds = new Map()
      if (backendLive) {
        for (const doc of readyDocs) {
          const rawFile = rawFilesRef.current.get(doc.id)
          if (rawFile) {
            const uploaded = await documentsApi.upload(rawFile, doc.totalPages)
            if (uploaded?.document?.id) {
              uploadedFileIds.set(doc.id, uploaded.document.id)
            }
          }
        }
      }

      const serverPayload = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: user?.email || '',
        deliveryType: fulfillment,
        deliveryZone,
        deliveryAddress: fulfillment === 'delivery' ? composedAddress : '',
        addressId: fulfillment === 'delivery' ? savedAddressId : null,
        pickupSlot: fulfillment === 'pickup' ? pickupSlot : '',
        deliveryLat: fulfillment === 'delivery' ? deliveryPosition.lat : null,
        deliveryLng: fulfillment === 'delivery' ? deliveryPosition.lng : null,
        notes: [primary.config.notes.trim(), addressForm.deliveryInstructions.trim()]
          .filter(Boolean)
          .join(' | '),
        items: readyDocs.map((d) => ({
          fileId: uploadedFileIds.get(d.id) || null,
          name: d.name,
          printType: d.config.colorMode,
          paperSize: d.config.paperSize,
          printSides: d.config.printSide,
          orientation: d.config.orientation,
          binding: d.config.binding,
          copies: d.config.copies,
          selectedPages: d.selectedPages,
          notes: d.config.notes.trim(),
        })),
      }

      const localPayload = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        fileName: orderFileName,
        fileType: primary.type,
        fileSize: readyDocs.reduce((s, d) => s + (d.size || 0), 0),
        totalPages: readyDocs.reduce((s, d) => s + d.totalPages, 0),
        selectedPages:
          readyDocs.length === 1
            ? primary.selectedPages
            : Array.from({ length: batchPricing.totalPagesSelected }, (_, i) => i + 1),
        colorMode: primary.config.colorMode,
        paperSize: primary.config.paperSize,
        printSide: primary.config.printSide,
        orientation: primary.config.orientation,
        copies: primary.config.copies,
        binding: primary.config.binding,
        notes: primary.config.notes.trim(),
        documents: readyDocs.map((d) => ({
          name: d.name,
          totalPages: d.totalPages,
          selectedPages: d.selectedPages,
          config: d.config,
          category: d.scanResult?.category || null,
        })),
        fulfillment,
        deliveryZone,
        pickupSlot: fulfillment === 'pickup' ? pickupSlot : '',
        address: fulfillment === 'delivery' ? composedAddress : '',
        deliveryLat: fulfillment === 'delivery' ? deliveryPosition.lat : null,
        deliveryLng: fulfillment === 'delivery' ? deliveryPosition.lng : null,
        pricing: {
          printingCost: batchPricing.printingCost,
          duplexSavings: batchPricing.duplexSavings,
          bindingCost: batchPricing.bindingCost,
          deliveryFee: batchPricing.deliveryFee,
          total: batchPricing.total,
          totalSheets: batchPricing.totalSheets,
        },
      }

      const order = await placeOrder(localPayload, { serverPayload, idempotencyKey })
      setPlacedOrder(order)
      addToast(`${t.print.orderSuccessTitle} (${order.id})`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      addToast(err?.message || t.print.uploadError, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const resetStudio = () => {
    pdfBuffersRef.current.clear()
    rawFilesRef.current.clear()
    setDocuments([])
    setActiveDocId(null)
    setPlacedOrder(null)
    setMobileStep(1)
  }

  if (placedOrder) {
    return (
      <PageTransition className="py-12 sm:py-20 px-4">
        <Card className="max-w-xl mx-auto text-center p-8 sm:p-10 border-blue-200">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 20 }}
            className="w-16 h-16 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mx-auto mb-5"
          >
            <CheckCircle2 className="w-9 h-9" />
          </motion.div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            {t.print.orderSuccessTitle}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{t.print.orderSuccessSub}</p>

          <div className="my-6 inline-flex flex-col items-center px-6 py-4 rounded-2xl bg-blue-50 border border-blue-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
              {t.track.details.orderId}
            </span>
            <span className="font-display text-3xl font-extrabold text-blue-900 tracking-wide mt-0.5">
              {placedOrder.id}
            </span>
          </div>

          <div className="text-left bg-slate-50 rounded-2xl p-4 text-sm space-y-2 border border-slate-100 mb-6">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t.track.details.file}</span>
              <span className="font-semibold text-slate-900 truncate max-w-[60%]">
                {placedOrder.fileName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t.track.details.specs}</span>
              <span className="font-semibold text-slate-900">
                {placedOrder.selectedPages.length} pgs • {placedOrder.paperSize} •{' '}
                {placedOrder.orientation === 'landscape' ? t.print.landscape : t.print.portrait}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t.track.details.total}</span>
              <span className="font-extrabold text-blue-700">
                {formatINR(placedOrder.pricing.total)}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link to={`/checkout/${encodeURIComponent(placedOrder.id)}`} className="flex-1">
              <Button size="lg" className="w-full min-h-[48px]">
                <ArrowRight className="w-4 h-4" />
                Proceed to Checkout
              </Button>
            </Link>
            <Link to={`/track?id=${encodeURIComponent(placedOrder.id)}`} className="flex-1">
              <Button variant="secondary" size="lg" className="w-full min-h-[48px]">
                <PackageSearch className="w-4 h-4" />
                {t.print.trackThisOrder}
              </Button>
            </Link>
          </div>
          <Button variant="ghost" size="sm" onClick={resetStudio} className="mt-3">
            <RotateCcw className="w-4 h-4" />
            {t.print.printAnother}
          </Button>
        </Card>
      </PageTransition>
    )
  }

  return (
    <PageTransition className="py-6 sm:py-10 pb-44 md:pb-24 bg-slate-50/50 min-h-[calc(100vh-4rem)] overflow-x-clip">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-5 sm:mb-7">
          <Badge tone="emerald" className="mb-2">
            {t.brand.badge}
          </Badge>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            {t.print.title}
          </h1>
          <p className="mt-1 text-sm sm:text-base text-slate-600">{t.print.subtitle}</p>
        </div>

        {/* Mobile Stepper Tabs */}
        <div className="md:hidden mb-5">
          <div className="flex items-center justify-between text-xs font-bold text-blue-800 mb-2">
            <span>
              {t.print.stepOf} {mobileStep} / 3
            </span>
            <span>{t.print.mobileSteps[mobileStep - 1]}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {t.print.mobileSteps.map((label, idx) => {
              const stepNum = idx + 1
              const active = mobileStep === stepNum
              const done = mobileStep > stepNum
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setMobileStep(stepNum)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    active ? 'bg-blue-600' : done ? 'bg-blue-300' : 'bg-slate-200'
                  }`}
                  aria-label={label}
                />
              )
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Builder Column */}
          <div className="lg:col-span-8 space-y-6">
            {/* Step 1: Upload & PDF Preview */}
            <div className={mobileStep === 1 ? 'block' : 'hidden md:block'}>
              <Card>
                <div className="flex items-center gap-2.5 mb-4">
                  <span className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <UploadCloud className="w-4 h-4" />
                  </span>
                  <h2 className="font-display font-bold text-lg text-slate-900">
                    {t.print.stepUpload}
                  </h2>
                </div>

                <FileUploader
                  documents={documents}
                  activeDocId={activeDoc?.id}
                  onSelectDoc={setActiveDocId}
                  onAddFiles={handleAddFiles}
                  onReplaceFile={handleReplaceFile}
                  onRemoveDoc={handleRemoveDoc}
                  onLoadSample={handleLoadSample}
                  onError={(msg) => addToast(msg, 'error')}
                />

                <PdfPreviewPanel
                  doc={activeDoc}
                  hasPdfBuffer={Boolean(activeDoc?.hasPdfBuffer)}
                  onChangeSelectedPages={(pages) =>
                    updateActiveDoc((d) => ({ ...d, selectedPages: pages }))
                  }
                  onChangeManualTotal={(count) =>
                    updateActiveDoc((d) => ({
                      ...d,
                      totalPages: count,
                      selectedPages: Array.from({ length: count }, (_, i) => i + 1),
                    }))
                  }
                  onRequestHighRes={handleRequestHighRes}
                />
              </Card>
            </div>

            {/* Step 2: Print Options */}
            <div className={mobileStep === 2 ? 'block' : 'hidden md:block'}>
              <Card>
                <div className="flex items-center gap-2.5 mb-5">
                  <span className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4" />
                  </span>
                  <h2 className="font-display font-bold text-lg text-slate-900">
                    {t.print.stepOptions}
                  </h2>
                </div>

                {activeDoc ? (
                  <PrintConfigPanel
                    config={activeDoc.config}
                    activeDocName={activeDoc.name}
                    onChange={(nextCfg) => updateActiveDoc((d) => ({ ...d, config: nextCfg }))}
                  />
                ) : (
                  <p className="text-sm text-slate-500 py-6 text-center">{t.print.noFileHint}</p>
                )}
              </Card>
            </div>

            {/* Step 3: AI Scanner + Fulfillment */}
            <div className={mobileStep === 3 ? 'block space-y-6' : 'hidden md:block md:space-y-6'}>
              <AiScannerPanel
                doc={activeDoc}
                scanning={Boolean(activeDoc && scanningDocId === activeDoc.id)}
                scanProgress={scanProgress}
                onRunScan={handleRunScan}
                onDismissSuggestion={handleDismissSuggestion}
                onApplySuggestion={handleApplySuggestion}
                onApplyRecommendation={handleApplyRecommendation}
              />

              <Card>
                <div className="flex items-center gap-2.5 mb-5">
                  <span className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <Truck className="w-4 h-4" />
                  </span>
                  <h2 className="font-display font-bold text-lg text-slate-900">
                    {t.print.stepDelivery}
                  </h2>
                </div>

                <LocationPicker
                  fulfillment={fulfillment}
                  onChangeFulfillment={setFulfillment}
                  pickupSlot={pickupSlot}
                  onChangePickupSlot={setPickupSlot}
                  addressForm={addressForm}
                  onChangeAddressForm={setAddressForm}
                  position={deliveryPosition}
                  onChangePosition={setDeliveryPosition}
                  locationConfirmed={locationConfirmed}
                  onChangeLocationConfirmed={setLocationConfirmed}
                  deliveryZone={deliveryZone}
                  onChangeDeliveryZone={setDeliveryZone}
                  onSelectSavedAddressId={setSavedAddressId}
                />

                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                      {t.print.customerName} *
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Rajesh Naidu"
                      className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                      {t.print.customerPhone} *
                    </label>
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+91 98480 00000"
                      className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none"
                    />
                  </div>
                </div>
              </Card>
            </div>
          </div>

          {/* Right Sticky Price Summary (always visible on desktop, visible on step 3 on mobile) */}
          <div className={`lg:col-span-4 ${mobileStep === 3 ? 'block' : 'hidden lg:block'}`}>
            <PriceSummaryCard
              batchPricing={batchPricing}
              documents={documents}
              submitting={submitting}
              onPlaceOrder={handlePlaceOrder}
            />
          </div>
        </div>
      </div>

      {/* Mobile Sticky Action Bar (positioned cleanly above MobileBottomNav) */}
      <AnimatePresence>
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="md:hidden fixed bottom-[92px] left-0 right-0 z-40 px-3 pb-1.5 pointer-events-none"
        >
          <div className="pointer-events-auto bg-white/95 backdrop-blur-md border border-blue-200 rounded-2xl shadow-lg shadow-slate-900/10 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                {t.print.total}
              </p>
              <p className="font-display text-lg font-extrabold text-blue-700 leading-tight tabular-nums">
                {formatINR(batchPricing.total)}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {mobileStep > 1 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-[42px] px-3"
                  onClick={() => {
                    setMobileStep((s) => Math.max(1, s - 1))
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                >
                  <ArrowLeft className="w-4 h-4" />
                  {t.print.backBtn}
                </Button>
              )}

              {mobileStep < 3 ? (
                <Button
                  size="sm"
                  className="min-h-[42px] px-4"
                  onClick={() => {
                    setMobileStep((s) => Math.min(3, s + 1))
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                >
                  {t.print.continueBtn}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled={submitting}
                  className="min-h-[42px] px-4"
                  onClick={handlePlaceOrder}
                >
                  {t.print.placeOrder}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </PageTransition>
  )
}
