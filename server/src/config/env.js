import dotenv from 'dotenv'

dotenv.config()

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseAnonKey: (process.env.SUPABASE_ANON_KEY || '').trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  storageBucket: (process.env.SUPABASE_STORAGE_BUCKET || 'quickprint-documents').trim(),
  signedUrlExpiresSeconds: Math.max(30, Math.min(900, Number(process.env.SIGNED_URL_EXPIRES_SECONDS) || 120)),
  documentRetentionHours: Math.max(1, Number(process.env.DOCUMENT_RETENTION_HOURS) || 72),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.0-flash').trim(),
  razorpayKeyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
  razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
  razorpayWebhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  allowLivePayments: process.env.ALLOW_LIVE_PAYMENTS === 'true',
}

export function isGeminiConfigured() {
  return Boolean(env.geminiApiKey && !env.geminiApiKey.includes('YOUR_'))
}

export function isRazorpayConfigured() {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) return false
  if (env.razorpayKeyId.includes('YOUR_')) return false
  // Refuse live keys unless explicitly approved by environment flag
  if (env.razorpayKeyId.startsWith('rzp_live_') && !env.allowLivePayments) return false
  return true
}

export function isSupabaseConfigured() {
  return Boolean(
    env.supabaseUrl &&
      env.supabaseAnonKey &&
      env.supabaseServiceRoleKey &&
      !env.supabaseUrl.includes('YOUR_PROJECT_REF')
  )
}
