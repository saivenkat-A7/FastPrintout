import { createClient } from '@supabase/supabase-js'
import { env, isSupabaseConfigured } from './env.js'

let adminClient = null
let anonClient = null

/**
 * Service-role client for server-authoritative operations ONLY.
 * Never expose SUPABASE_SERVICE_ROLE_KEY to the browser!
 */
export function getSupabaseAdmin() {
  if (!isSupabaseConfigured()) return null
  if (!adminClient) {
    adminClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  }
  return adminClient
}

/**
 * Anon client for user auth flows (signInWithPassword, resetPasswordForEmail, signUp).
 */
export function getSupabaseAnon() {
  if (!isSupabaseConfigured()) return null
  if (!anonClient) {
    anonClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  }
  return anonClient
}

/**
 * Express middleware that returns clean 503 if Supabase env vars aren't configured yet.
 */
export function requireSupabase(_req, res, next) {
  if (!isSupabaseConfigured()) {
    return res.status(503).json({
      error: 'Database is not configured yet. Please set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in server/.env.',
      code: 'SUPABASE_NOT_CONFIGURED',
    })
  }
  return next()
}
