import crypto from 'node:crypto'
import { Router } from 'express'
import { env } from '../config/env.js'
import { getSupabaseAdmin, requireSupabase } from '../config/supabase.js'
import { optionalAuth, requireAuth } from '../middleware/auth.js'
import { uploadLimiter } from '../middleware/rateLimit.js'
import {
  detectTrueMimeType,
  estimatePdfPageCount,
  uploadMiddleware,
} from '../middleware/upload.js'
import { sanitizeFilename } from '../utils/orderState.js'

const router = Router()

function runMulter(req, res) {
  return new Promise((resolve, reject) => {
    uploadMiddleware.single('file')(req, res, (err) => {
      if (err) return reject(err)
      return resolve()
    })
  })
}

router.post('/upload', uploadLimiter, requireSupabase, optionalAuth, async (req, res) => {
  try {
    await runMulter(req, res)
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Invalid file upload.' })
  }

  const file = req.file
  if (!file || !file.buffer) {
    return res.status(400).json({ error: 'No file attached. Send multipart field named "file".' })
  }
  if (file.size === 0 || file.buffer.length === 0) {
    return res.status(400).json({ error: 'Empty files are not allowed.' })
  }

  // Server-side magic byte verification prevents spoofed extensions/MIME types
  const trueMime = detectTrueMimeType(file.buffer)
  if (!trueMime) {
    return res.status(400).json({
      error: 'Unsupported or corrupted file content. Only real PDF, JPG, and PNG files are allowed.',
    })
  }

  const safeName = sanitizeFilename(file.originalname)
  const ownerFolder = req.user?.id || 'guest'
  const fileUuid = crypto.randomUUID()
  const storagePath = `${ownerFolder}/${fileUuid}-${safeName}`

  const pageCount =
    trueMime === 'application/pdf'
      ? estimatePdfPageCount(file.buffer, Number(req.body?.pageCount) || 1)
      : 1

  const expiresAt = new Date(Date.now() + env.documentRetentionHours * 60 * 60 * 1000).toISOString()
  const supabase = getSupabaseAdmin()

  const { error: uploadError } = await supabase.storage
    .from(env.storageBucket)
    .upload(storagePath, file.buffer, {
      contentType: trueMime,
      upsert: false,
    })

  if (uploadError) {
    return res.status(500).json({ error: `Private storage upload failed: ${uploadError.message}` })
  }

  const { data: meta, error: dbError } = await supabase
    .from('print_files')
    .insert({
      user_id: req.user?.id || null,
      original_filename: file.originalname.slice(0, 200),
      storage_path: storagePath,
      file_type: trueMime,
      file_size: file.size,
      page_count: pageCount,
      expires_at: expiresAt,
    })
    .select('id, order_id, original_filename, file_type, file_size, page_count, created_at, expires_at')
    .single()

  if (dbError) {
    // Clean up orphaned object immediately
    await supabase.storage.from(env.storageBucket).remove([storagePath]).catch(() => {})
    return res.status(500).json({ error: dbError.message })
  }

  return res.status(201).json({ document: meta })
})

router.get('/:id', requireSupabase, requireAuth, async (req, res) => {
  const supabase = getSupabaseAdmin()
  const { data: fileRow, error } = await supabase
    .from('print_files')
    .select('id, order_id, user_id, original_filename, storage_path, file_type, file_size, page_count, created_at, expires_at')
    .eq('id', req.params.id)
    .maybeSingle()

  if (error || !fileRow) {
    return res.status(404).json({ error: 'Document not found.' })
  }

  // Strictly enforce ownership or admin permission
  const isOwner = fileRow.user_id && fileRow.user_id === req.user.id
  const isAdmin = req.user.role === 'admin'
  if (!isOwner && !isAdmin) {
    return res.status(403).json({ error: 'You do not have permission to access this document.' })
  }

  const { data: signed, error: signError } = await supabase.storage
    .from(env.storageBucket)
    .createSignedUrl(fileRow.storage_path, env.signedUrlExpiresSeconds)

  if (signError || !signed?.signedUrl) {
    return res.status(500).json({ error: 'Could not generate secure download link.' })
  }

  return res.json({
    document: {
      id: fileRow.id,
      order_id: fileRow.order_id,
      original_filename: fileRow.original_filename,
      file_type: fileRow.file_type,
      file_size: fileRow.file_size,
      page_count: fileRow.page_count,
      created_at: fileRow.created_at,
      expires_at: fileRow.expires_at,
    },
    signedUrl: signed.signedUrl,
    expiresInSeconds: env.signedUrlExpiresSeconds,
  })
})

router.delete('/:id', requireSupabase, requireAuth, async (req, res) => {
  const supabase = getSupabaseAdmin()
  const { data: fileRow, error } = await supabase
    .from('print_files')
    .select('id, user_id, storage_path')
    .eq('id', req.params.id)
    .maybeSingle()

  if (error || !fileRow) {
    return res.status(404).json({ error: 'Document not found.' })
  }

  const isOwner = fileRow.user_id && fileRow.user_id === req.user.id
  const isAdmin = req.user.role === 'admin'
  if (!isOwner && !isAdmin) {
    return res.status(403).json({ error: 'You do not have permission to delete this document.' })
  }

  await supabase.storage.from(env.storageBucket).remove([fileRow.storage_path])
  await supabase.from('print_files').delete().eq('id', fileRow.id)

  return res.json({ ok: true, deletedId: fileRow.id })
})

export default router
