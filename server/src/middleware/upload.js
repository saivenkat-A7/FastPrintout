import multer from 'multer'

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024 // 25 MB
export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
])

// Memory storage ONLY — NEVER write private customer documents to Render's local filesystem!
export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const normalized = file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype
    if (!ALLOWED_MIME_TYPES.has(normalized)) {
      return cb(new Error('Only PDF, JPG, and PNG documents are allowed.'))
    }
    return cb(null, true)
  },
})

/**
 * Verifies file magic bytes so spoofed extensions or MIME headers are rejected.
 */
export function detectTrueMimeType(buffer) {
  if (!buffer || buffer.length < 8) return null

  // PDF: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf'
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png'
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg'
  }

  return null
}

/**
 * Best-effort PDF page count check on server buffer without external native binaries.
 */
export function estimatePdfPageCount(buffer, fallback = 1) {
  try {
    const latin1 = buffer.toString('latin1')
    const matches = latin1.match(/\/Type\s*\/Page(?!s)\b/g)
    if (matches && matches.length > 0) {
      return Math.min(2000, matches.length)
    }
  } catch {
    // ignore
  }
  return Math.max(1, Number(fallback) || 1)
}
