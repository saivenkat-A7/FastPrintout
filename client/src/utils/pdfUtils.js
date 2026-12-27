import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

/**
 * Loads a PDF File and renders page thumbnails with real progress updates
 * and page orientation metadata. Keeps buffer out of React state for memory hygiene.
 */
export async function extractPdfThumbnails(file, options = {}) {
  const { maxPreviewPages = 40, scale = 0.5, onProgress } = options
  onProgress?.(5)

  const buffer = await file.arrayBuffer()
  onProgress?.(18)

  const loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) })
  const pdf = await loadingTask.promise
  const numPages = pdf.numPages
  const count = Math.min(numPages, maxPreviewPages)
  const pages = []

  for (let i = 1; i <= count; i++) {
    const page = await pdf.getPage(i)
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    await page.render({ canvasContext: ctx, viewport }).promise

    const orientation = canvas.width > canvas.height * 1.05 ? 'landscape' : 'portrait'
    pages.push({
      pageNumber: i,
      dataUrl: canvas.toDataURL('image/jpeg', 0.9),
      width: canvas.width,
      height: canvas.height,
      orientation,
    })

    onProgress?.(Math.min(98, Math.round(20 + (i / count) * 76)))
  }

  onProgress?.(100)

  return {
    numPages,
    pages,
    truncated: numPages > maxPreviewPages,
    buffer,
  }
}

/**
 * Renders a single PDF page to a fresh canvas (for high-res zoom preview or OCR scanning).
 */
export async function renderPdfPageCanvas(buffer, pageNumber, scale = 1.6) {
  const loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) })
  const pdf = await loadingTask.promise
  const page = await pdf.getPage(pageNumber)
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  await page.render({ canvasContext: ctx, viewport }).promise
  return {
    canvas,
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
    orientation: canvas.width > canvas.height * 1.05 ? 'landscape' : 'portrait',
  }
}

export async function renderHighResPdfPage(buffer, pageNumber, scale = 1.6) {
  const res = await renderPdfPageCanvas(buffer, pageNumber, scale)
  return res.dataUrl
}

/**
 * Extracts embedded digital text layer from PDF.js without needing OCR when already digital.
 */
export async function extractPdfTextLayer(buffer, pageNumber) {
  const loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) })
  const pdf = await loadingTask.promise
  const page = await pdf.getPage(pageNumber)
  const textContent = await page.getTextContent()
  return textContent.items.map((item) => item.str).join(' ').replace(/\s+/g, ' ').trim()
}

/**
 * Loads an image dataUrl into an HTMLImageElement for pixel inspection or OCR.
 */
export function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

export async function imageToCanvas(src, maxWidth = 1400) {
  const img = await loadImageElement(src)
  const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return {
    canvas,
    width: canvas.width,
    height: canvas.height,
    orientation: canvas.width > canvas.height * 1.05 ? 'landscape' : 'portrait',
  }
}

/**
 * Parses a human page range string such as "1-3, 5, 8-10" into a sorted unique array.
 * Returns null if invalid syntax or out of bounds.
 */
export function parsePageRange(input, maxPage) {
  const cleaned = (input || '').trim()
  if (!cleaned) {
    return Array.from({ length: maxPage }, (_, i) => i + 1)
  }

  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean)
  const result = new Set()

  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const n = Number(part)
      if (n < 1 || n > maxPage) return null
      result.add(n)
    } else if (/^\d+\s*-\s*\d+$/.test(part)) {
      const [aRaw, bRaw] = part.split('-').map((x) => Number(x.trim()))
      const start = Math.min(aRaw, bRaw)
      const end = Math.max(aRaw, bRaw)
      if (start < 1 || end > maxPage) return null
      for (let i = start; i <= end; i++) {
        result.add(i)
      }
    } else {
      return null
    }
  }

  return result.size > 0 ? Array.from(result).sort((a, b) => a - b) : null
}

/**
 * Formats a sorted page array back into compact range notation (e.g., [1,2,3,5] => "1-3, 5").
 */
export function formatPageRange(pages = []) {
  if (!pages.length) return ''
  const sorted = Array.from(new Set(pages)).sort((a, b) => a - b)
  const ranges = []
  let start = sorted[0]
  let end = sorted[0]

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i]
    } else {
      ranges.push(start === end ? `${start}` : `${start}-${end}`)
      start = sorted[i]
      end = sorted[i]
    }
  }
  ranges.push(start === end ? `${start}` : `${start}-${end}`)
  return ranges.join(', ')
}

/**
 * Generates a realistic 4-page preview deck for quick testing (including 1 intentionally
 * blank page on page 4? No, keep all legible lecture pages so users can test ranges cleanly).
 */
export function generateSampleDocumentPreviews() {
  const titles = [
    { heading: 'UNIT 1: DBMS ARCHITECTURE', sub: 'FastPrintout Sample Lecture Notes', tag: 'COVER', orientation: 'portrait' },
    { heading: 'ER Diagrams & Normalization', sub: '1NF, 2NF, 3NF and BCNF examples', tag: 'PAGE 2', orientation: 'portrait' },
    { heading: 'SQL Joins & Indexing', sub: 'INNER, LEFT, RIGHT and B+ Trees', tag: 'PAGE 3', orientation: 'portrait' },
    { heading: 'Practice Questions & Key', sub: 'Semester Exam Quick Revision', tag: 'PAGE 4', orientation: 'portrait' },
  ]

  return titles.map((item, idx) => {
    const canvas = document.createElement('canvas')
    canvas.width = 420
    canvas.height = 594
    const ctx = canvas.getContext('2d')

    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    ctx.fillStyle = idx === 0 ? '#2563eb' : '#EFF6FF'
    ctx.fillRect(0, 0, canvas.width, idx === 0 ? 132 : 62)

    ctx.fillStyle = idx === 0 ? '#EFF6FF' : '#1d4ed8'
    ctx.font = 'bold 16px Inter, sans-serif'
    ctx.fillText(item.tag, 30, idx === 0 ? 48 : 38)

    ctx.fillStyle = idx === 0 ? '#FFFFFF' : '#0F172A'
    ctx.font = 'bold 23px Inter, sans-serif'
    ctx.fillText(item.heading.slice(0, 26), 30, idx === 0 ? 92 : 112)

    ctx.fillStyle = '#334155'
    ctx.font = '15px Inter, sans-serif'
    ctx.fillText(item.sub, 30, idx === 0 ? 172 : 144)

    ctx.fillStyle = '#475569'
    ctx.font = '13px Inter, sans-serif'
    const lines = [
      'A database management system organizes data into',
      'structured schemas with ACID transaction safety.',
      'Primary keys uniquely identify every record while',
      'foreign keys enforce relational integrity rules.',
      'Indexing with B+ Trees speeds up read queries',
      'across large tables in college lab projects.',
    ]
    lines.forEach((line, li) => {
      ctx.fillText(line, 30, (idx === 0 ? 226 : 196) + li * 26)
    })

    if (idx === 2) {
      ctx.fillStyle = '#DBEAFE'
      ctx.fillRect(30, 365, 360, 108)
      ctx.fillStyle = '#2563eb'
      ctx.fillRect(58, 422, 42, 40)
      ctx.fillRect(120, 394, 42, 68)
      ctx.fillRect(182, 408, 42, 54)
      ctx.fillRect(244, 382, 42, 80)
      ctx.fillRect(306, 412, 42, 50)
    }

    ctx.fillStyle = '#94A3B8'
    ctx.font = '13px Inter, sans-serif'
    ctx.fillText(`Page ${idx + 1} of 4`, 312, 566)

    return {
      pageNumber: idx + 1,
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
      orientation: item.orientation,
    }
  })
}
