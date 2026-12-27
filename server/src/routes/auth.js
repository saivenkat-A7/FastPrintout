import { Router } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import { getSupabaseAdmin, getSupabaseAnon, requireSupabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { authLimiter } from '../middleware/rateLimit.js'

const router = Router()

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().max(25).optional().default(''),
  password: z.string().min(6).max(128),
  preferredLanguage: z.enum(['en', 'te']).optional().default('en'),
})

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
})

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(25).optional(),
  preferredLanguage: z.enum(['en', 'te']).optional(),
})

const forgotSchema = z.object({
  email: z.string().trim().email(),
})

router.post('/register', authLimiter, requireSupabase, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid registration details.', details: parsed.error.flatten() })
  }

  const { fullName, email, phone, password, preferredLanguage } = parsed.data
  const supabaseAnon = getSupabaseAnon()
  const supabaseAdmin = getSupabaseAdmin()

  const { data, error } = await supabaseAnon.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        phone,
        preferred_language: preferredLanguage,
      },
    },
  })

  if (error) {
    return res.status(400).json({ error: error.message })
  }

  if (data.user) {
    await supabaseAdmin.from('users').upsert(
      {
        id: data.user.id,
        full_name: fullName,
        email: email.toLowerCase(),
        phone,
        preferred_language: preferredLanguage,
        role: 'customer',
      },
      { onConflict: 'id' }
    )
  }

  return res.status(201).json({
    user: data.user
      ? {
          id: data.user.id,
          email: data.user.email,
          full_name: fullName,
          phone,
          preferred_language: preferredLanguage,
          role: 'customer',
        }
      : null,
    session: data.session
      ? {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          expires_at: data.session.expires_at,
        }
      : null,
    needsEmailVerification: !data.session,
  })
})

router.post('/login', authLimiter, requireSupabase, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please provide a valid email and password.' })
  }

  const supabaseAnon = getSupabaseAnon()
  const supabaseAdmin = getSupabaseAdmin()
  const { data, error } = await supabaseAnon.auth.signInWithPassword(parsed.data)

  if (error || !data?.session || !data?.user) {
    return res.status(401).json({ error: error?.message || 'Invalid email or password.' })
  }

  const { data: profile, error: profileErr } = await supabaseAdmin
    .from('users')
    .select('id, full_name, email, phone, preferred_language, role, is_disabled, created_at')
    .eq('id', data.user.id)
    .maybeSingle()

  if (profileErr) {
    console.error('[Auth Login Profile Error]', profileErr.message)
    return res.status(500).json({
      error: `Could not read user profile from database (${profileErr.message}). Run supabase/migrations/006_grants.sql in Supabase SQL Editor.`,
    })
  }

  if (profile?.is_disabled) {
    return res.status(403).json({ error: 'This account has been disabled. Please contact support.' })
  }

  return res.json({
    user: profile || {
      id: data.user.id,
      email: data.user.email,
      full_name: data.user.user_metadata?.full_name || '',
      phone: data.user.user_metadata?.phone || '',
      preferred_language: 'en',
      role: 'customer',
    },
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
    },
  })
})

router.post('/logout', requireSupabase, async (req, res) => {
  const authHeader = req.headers.authorization || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null
  if (token) {
    const supabaseAdmin = getSupabaseAdmin()
    await supabaseAdmin.auth.admin.signOut(token).catch(() => {})
  }
  return res.json({ ok: true })
})

router.post('/forgot-password', authLimiter, requireSupabase, async (req, res) => {
  const parsed = forgotSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please provide a valid email address.' })
  }
  const supabaseAnon = getSupabaseAnon()
  const redirectTo = `${env.clientOrigins[0]}/account`
  await supabaseAnon.auth.resetPasswordForEmail(parsed.data.email, { redirectTo }).catch(() => {})
  // Always return generic success to avoid email enumeration
  return res.json({ ok: true, message: 'If that email exists, a password reset link has been sent.' })
})

router.get('/me', requireSupabase, requireAuth, (req, res) => {
  return res.json({ user: req.user })
})

router.put('/me', requireSupabase, requireAuth, async (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid profile update.', details: parsed.error.flatten() })
  }

  const updates = {}
  if (parsed.data.fullName !== undefined) updates.full_name = parsed.data.fullName
  if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone
  if (parsed.data.preferredLanguage !== undefined) updates.preferred_language = parsed.data.preferredLanguage

  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('users')
    .update(updates)
    .eq('id', req.user.id)
    .select('id, full_name, email, phone, preferred_language, role, created_at')
    .single()

  if (error) return res.status(400).json({ error: error.message })
  return res.json({ user: data })
})

export default router
