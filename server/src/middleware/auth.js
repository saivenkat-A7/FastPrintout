import { getSupabaseAdmin } from '../config/supabase.js'

function extractBearerToken(req) {
  const header = req.headers.authorization || ''
  if (!header.startsWith('Bearer ')) return null
  return header.slice(7).trim() || null
}

async function resolveUserFromToken(token) {
  if (!token) return null
  const supabase = getSupabaseAdmin()
  if (!supabase) return null

  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user) return null

  const { data: profile } = await supabase
    .from('users')
    .select('id, full_name, email, phone, preferred_language, role, is_disabled, created_at')
    .eq('id', data.user.id)
    .maybeSingle()

  if (profile?.is_disabled) {
    const err = new Error('This account has been disabled. Please contact support.')
    err.status = 403
    throw err
  }

  return {
    id: data.user.id,
    email: data.user.email,
    full_name: profile?.full_name || data.user.user_metadata?.full_name || '',
    phone: profile?.phone || data.user.user_metadata?.phone || '',
    preferred_language: profile?.preferred_language || 'en',
    role: profile?.role || 'customer',
    is_disabled: Boolean(profile?.is_disabled),
    created_at: profile?.created_at || data.user.created_at,
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req)
    if (token) {
      req.user = await resolveUserFromToken(token)
      req.accessToken = token
    } else {
      req.user = null
    }
  } catch {
    req.user = null
  }
  next()
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req)
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' })
    }
    const user = await resolveUserFromToken(token)
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired session token.' })
    }
    req.user = user
    req.accessToken = token
    return next()
  } catch (err) {
    if (err?.status === 403) {
      return res.status(403).json({ error: err.message })
    }
    return res.status(401).json({ error: 'Authentication failed.' })
  }
}

export async function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator permission required.' })
    }
    return next()
  })
}

export async function requireStaff(req, res, next) {
  return requireAuth(req, res, () => {
    if (!['admin', 'delivery'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Authorized staff permission required.' })
    }
    return next()
  })
}
