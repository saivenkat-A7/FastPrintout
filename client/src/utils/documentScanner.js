import { extractPdfTextLayer, imageToCanvas, renderPdfPageCanvas } from './pdfUtils'

/**
 * Analyzes a rendered canvas for blankness, contrast/readability, and edge sharpness.
 * Runs 100% locally in the browser — zero data leaves the user's device.
 */
export function analyzeCanvasMetrics(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const w = canvas.width
  const h = canvas.height
  // Sample on a compact grid for instant performance
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 14000)))
  const imageData = ctx.getImageData(0, 0, w, h).data

  let sampled = 0
  let nonWhite = 0
  let lumSum = 0
  let lumSqSum = 0
  let edgeDiffSum = 0
  let edgeCount = 0

  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const idx = (y * w + x) * 4
      const r = imageData[idx]
      const g = imageData[idx + 1]
      const b = imageData[idx + 2]
      const lum = 0.299 * r + 0.587 * g + 0.114 * b

      sampled++
      lumSum += lum
      lumSqSum += lum * lum
      if (lum < 238) nonWhite++

      if (x + step < w) {
        const rightIdx = (y * w + (x + step)) * 4
        const rightLum =
          0.299 * imageData[rightIdx] +
          0.587 * imageData[rightIdx + 1] +
          0.114 * imageData[rightIdx + 2]
        edgeDiffSum += Math.abs(lum - rightLum)
        edgeCount++
      }
    }
  }

  const inkRatio = sampled > 0 ? nonWhite / sampled : 0
  const meanLum = sampled > 0 ? lumSum / sampled : 255
  const variance = sampled > 0 ? Math.max(0, lumSqSum / sampled - meanLum * meanLum) : 0
  const contrastStd = Math.sqrt(variance)
  const sharpness = edgeCount > 0 ? edgeDiffSum / edgeCount : 0

  const isBlank = inkRatio < 0.008 && contrastStd < 8
  const isLowContrast = !isBlank && contrastStd < 22
  const isDark = !isBlank && meanLum < 95
  const isLowSharpness = !isBlank && sharpness < 4.2 && inkRatio > 0.02

  return {
    inkRatio: Number((inkRatio * 100).toFixed(2)),
    meanLum: Math.round(meanLum),
    contrastStd: Number(contrastStd.toFixed(1)),
    sharpness: Number(sharpness.toFixed(1)),
    isBlank,
    isLowQuality: isLowContrast || isDark || isLowSharpness,
    qualityReason: isDark ? 'dark' : isLowContrast ? 'low_contrast' : isLowSharpness ? 'blurry' : null,
  }
}

/**
 * Classifies extracted document text into a practical print-shop category locally.
 */
export function classifyDocumentCategory(text = '', fileName = '') {
  const combined = `${fileName} ${text}`.toLowerCase()
  const rules = [
    {
      id: 'hall_ticket',
      keywords: ['hall ticket', 'admit card', 'roll number', 'exam centre', 'exam center', 'invigilator', 'reporting time', 'examination hall'],
    },
    {
      id: 'resume',
      keywords: ['resume', 'curriculum vitae', 'cv', 'work experience', 'technical skills', 'linkedin', 'github', 'career objective'],
    },
    {
      id: 'certificate',
      keywords: ['certificate', 'certify that', 'awarded to', 'completion', 'achievement', 'hereby certified', 'marks memo', 'transcript'],
    },
    {
      id: 'assignment',
      keywords: ['assignment', 'unit ', 'chapter', 'lecture', 'notes', 'theorem', 'database', 'sql', 'semester', 'syllabus', 'algorithm', 'er diagram', 'submission date', 'faculty'],
    },
    {
      id: 'application_form',
      keywords: ['application form', 'signature', 'declaration', 'date of birth', 'applicant', 'registration form', 'passport size photo', 'form no'],
    },
  ]

  let best = { id: 'general', score: 0 }
  for (const rule of rules) {
    const score = rule.keywords.reduce((acc, kw) => acc + (combined.includes(kw) ? 1 : 0), 0)
    if (score > best.score) best = { id: rule.id, score }
  }
  return best.id
}

/**
 * Recommends sensible printing options based on detected category & page count.
 */
export function recommendPrintOptions(category = 'general', pageCount = 1, dominantOrientation = 'portrait') {
  switch (category) {
    case 'resume':
      return {
        colorMode: 'color',
        paperSize: 'A4',
        printSide: 'single',
        orientation: 'portrait',
        binding: 'none',
        reasonKey: 'resume',
      }
    case 'hall_ticket':
      return {
        colorMode: 'bw',
        paperSize: 'A4',
        printSide: 'single',
        orientation: 'portrait',
        binding: 'none',
        reasonKey: 'hall_ticket',
      }
    case 'certificate':
      return {
        colorMode: 'color',
        paperSize: 'A4',
        printSide: 'single',
        orientation: dominantOrientation,
        binding: 'none',
        reasonKey: 'certificate',
      }
    case 'assignment':
      return {
        colorMode: 'bw',
        paperSize: 'A4',
        printSide: pageCount >= 2 ? 'double' : 'single',
        orientation: 'portrait',
        binding: pageCount >= 10 ? 'spiral' : pageCount >= 3 ? 'staple' : 'none',
        reasonKey: 'assignment',
      }
    case 'application_form':
      return {
        colorMode: 'bw',
        paperSize: 'A4',
        printSide: 'single',
        orientation: 'portrait',
        binding: pageCount >= 2 ? 'staple' : 'none',
        reasonKey: 'application_form',
      }
    default:
      return {
        colorMode: 'bw',
        paperSize: 'A4',
        printSide: pageCount >= 2 ? 'double' : 'single',
        orientation: dominantOrientation,
        binding: pageCount >= 12 ? 'spiral' : 'none',
        reasonKey: 'general',
      }
  }
}

/**
 * Builds an optional concise local extractive summary (no external LLM calls).
 */
export function buildLocalSummary(text = '', maxSentences = 3) {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean || clean.length < 30) return ''

  const sentences = clean
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && s.length <= 260)

  if (sentences.length === 0) {
    return clean.slice(0, 220) + (clean.length > 220 ? '…' : '')
  }

  // Score sentences by information density (non-stopword token count & numeric presence)
  const stop = new Set(['the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were', 'have', 'has', 'will', 'your', 'our', 'not', 'but', 'all', 'can'])
  const scored = sentences.map((sentence, idx) => {
    const words = sentence.toLowerCase().match(/[a-z]{3,}/g) || []
    const meaningful = words.filter((w) => !stop.has(w)).length
    const hasNumber = /\d/.test(sentence) ? 1.5 : 0
    const posBonus = idx === 0 ? 2 : 0
    return { sentence, idx, score: meaningful + hasNumber + posBonus }
  })

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => a.idx - b.idx)
    .map((item) => item.sentence)
    .join(' ')
}

/**
 * Runs complete local inspection + optional Tesseract.js OCR on the active document.
 * NEVER sends files or text to any external AI provider.
 */
export async function runLocalDocumentScan({
  doc,
  pdfBuffer,
  includeOcr = true,
  selectedOrientation = 'portrait',
  onProgress,
}) {
  const pageReports = []
  const suggestions = []
  const blankPages = []
  const lowQualityPages = []
  const mismatchOrientationPages = []

  const totalToInspect = doc.previews.length
  onProgress?.({ stage: 'inspecting', percent: 8 })

  // 1) Inspect every previewed page locally with PDF.js / canvas metrics
  for (let i = 0; i < totalToInspect; i++) {
    const page = doc.previews[i]
    const canvasInfo = await imageToCanvas(page.dataUrl, 900)
    const metrics = analyzeCanvasMetrics(canvasInfo.canvas)
    const detectedOrientation = page.orientation || canvasInfo.orientation

    if (metrics.isBlank) blankPages.push(page.pageNumber)
    if (metrics.isLowQuality) lowQualityPages.push(page.pageNumber)
    if (detectedOrientation !== selectedOrientation) {
      mismatchOrientationPages.push(page.pageNumber)
    }

    pageReports.push({
      pageNumber: page.pageNumber,
      orientation: detectedOrientation,
      ...metrics,
    })

    onProgress?.({
      stage: 'inspecting',
      percent: Math.round(8 + ((i + 1) / Math.max(1, totalToInspect)) * (includeOcr ? 32 : 84)),
    })
  }

  // 2) Extract text: prefer embedded PDF.js text layer first, then Tesseract.js OCR if requested
  let extractedText = ''
  let ocrConfidence = null
  let ocrSource = 'none'

  if (pdfBuffer && totalToInspect > 0) {
    try {
      const layerParts = []
      const pagesToRead = Math.min(totalToInspect, 4)
      for (let p = 1; p <= pagesToRead; p++) {
        const txt = await extractPdfTextLayer(pdfBuffer, p)
        if (txt) layerParts.push(txt)
      }
      if (layerParts.join(' ').trim().length > 25) {
        extractedText = layerParts.join('\n\n')
        ocrSource = 'pdf_text'
        ocrConfidence = 98
      }
    } catch {
      // Fallback to OCR below
    }
  }

  if (includeOcr && !extractedText && totalToInspect > 0) {
    onProgress?.({ stage: 'ocr', percent: 42 })
    try {
      // Lazy-load tesseract.js so initial page load stays fast
      const { createWorker } = await import('tesseract.js')
      const targetPage = doc.previews[0]
      let sourceForOcr = targetPage.dataUrl

      if (pdfBuffer) {
        const hiRes = await renderPdfPageCanvas(pdfBuffer, targetPage.pageNumber, 1.8)
        sourceForOcr = hiRes.dataUrl
      }

      const worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            onProgress?.({
              stage: 'ocr',
              percent: Math.min(96, Math.round(45 + m.progress * 50)),
            })
          }
        },
      })

      const { data } = await worker.recognize(sourceForOcr)
      await worker.terminate()

      extractedText = (data?.text || '').trim()
      ocrConfidence = typeof data?.confidence === 'number' ? Math.round(data.confidence) : null
      ocrSource = 'tesseract'
    } catch {
      ocrSource = 'error'
    }
  }

  // 3) Build actionable suggestions for user review & dismissal
  if (blankPages.length > 0) {
    suggestions.push({
      id: `blank-${blankPages.join(',')}`,
      type: 'blank_pages',
      severity: 'warning',
      pages: blankPages,
      actionType: 'deselect_pages',
    })
  }

  if (mismatchOrientationPages.length > 0) {
    const suggestedOrientation = selectedOrientation === 'portrait' ? 'landscape' : 'portrait'
    suggestions.push({
      id: `orient-${suggestedOrientation}`,
      type: 'orientation_mismatch',
      severity: 'info',
      pages: mismatchOrientationPages,
      suggestedOrientation,
      actionType: 'set_orientation',
    })
  }

  if (lowQualityPages.length > 0) {
    suggestions.push({
      id: `quality-${lowQualityPages.join(',')}`,
      type: 'low_quality',
      severity: 'warning',
      pages: lowQualityPages,
      reason: pageReports.find((r) => r.isLowQuality)?.qualityReason || 'low_contrast',
      actionType: null,
    })
  }

  if (ocrSource === 'tesseract' && ocrConfidence !== null && ocrConfidence < 55 && extractedText.length > 0) {
    suggestions.push({
      id: 'low-ocr-conf',
      type: 'low_ocr_confidence',
      severity: 'warning',
      confidence: ocrConfidence,
      actionType: null,
    })
  }

  const wordCount = extractedText ? extractedText.split(/\s+/).filter(Boolean).length : 0
  const category = classifyDocumentCategory(extractedText, doc.name)
  const summary = buildLocalSummary(extractedText, 3)
  const landscapeCount = pageReports.filter((r) => r.orientation === 'landscape').length
  const dominantOrientation = landscapeCount > pageReports.length / 2 ? 'landscape' : 'portrait'
  const recommendation = recommendPrintOptions(category, doc.totalPages || totalToInspect, dominantOrientation)

  onProgress?.({ stage: 'done', percent: 100 })

  return {
    scannedAt: new Date().toISOString(),
    pageReports,
    blankPages,
    lowQualityPages,
    mismatchOrientationPages,
    extractedText,
    wordCount,
    ocrConfidence,
    ocrSource,
    category,
    summary,
    recommendation,
    suggestions,
  }
}
