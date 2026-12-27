import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env, isGeminiConfigured, isRazorpayConfigured, isSupabaseConfigured } from './config/env.js'
import { generalLimiter } from './middleware/rateLimit.js'
import addressRoutes from './routes/addresses.js'
import adminRoutes from './routes/admin.js'
import aiRoutes from './routes/ai.js'
import authRoutes from './routes/auth.js'
import documentRoutes from './routes/documents.js'
import handoverRoutes from './routes/handover.js'
import healthRoutes from './routes/health.js'
import orderRoutes from './routes/orders.js'
import paymentRoutes from './routes/payments.js'
import pricingRoutes from './routes/pricing.js'
import shopRoutes from './routes/shop.js'
import { purgeExpiredDocuments } from './utils/retention.js'

export const app = express()

app.set('trust proxy', 1)
app.use(helmet())
app.use(
  cors({
    origin: (origin, cb) => {
      if (
        !origin ||
        env.clientOrigins.includes(origin) ||
        (env.nodeEnv !== 'production' && env.clientOrigins.includes('*'))
      ) {
        return cb(null, true)
      }
      return cb(new Error('Origin not allowed by CORS'))
    },
    credentials: true,
  })
)
app.use(generalLimiter)

// Preserve raw body for HMAC-SHA256 Razorpay webhook signature verification
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      if (req.originalUrl?.startsWith('/api/payments/webhook')) {
        req.rawBody = buf
      }
    },
  })
)

// REST API Routes
app.use('/api/health', healthRoutes)
app.get('/api/ready', (_req, res) => {
  res.json({
    ok: true,
    supabaseConfigured: isSupabaseConfigured(),
    geminiConfigured: isGeminiConfigured(),
    razorpayConfigured: isRazorpayConfigured(),
    storageBucket: env.storageBucket,
  })
})
app.use('/api/auth', authRoutes)
app.use('/api/documents', documentRoutes)
app.use('/api/orders', orderRoutes)
app.use('/api/handover', handoverRoutes)
app.use('/api/payments', paymentRoutes)
app.use('/api/pricing', pricingRoutes)
app.use('/api/shop', shopRoutes)
app.use('/api/addresses', addressRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/ai', aiRoutes)

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` })
})

// Central error handler (never leaks stack traces, passwords, or secrets)
app.use((err, req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON request body.' })
  }
  const status = err.status || (err.message === 'Origin not allowed by CORS' ? 403 : 500)
  if (status >= 500 && env.nodeEnv !== 'test') {
    console.error(`[API Error] ${req.method} ${req.path} -> ${status}: ${err.name || 'Error'}`)
  }
  const message =
    env.nodeEnv === 'production' && status === 500
      ? 'Internal server error.'
      : err.message || 'Unexpected server error.'
  return res.status(status).json({ error: message })
})

// Only start listener when executed directly (allows Supertest to import `app`)
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectRun) {
  if (isSupabaseConfigured()) {
    setInterval(() => {
      purgeExpiredDocuments().catch(() => {})
    }, 6 * 60 * 60 * 1000).unref?.()
  }

  app.listen(env.port, () => {
    console.log(`FastPrintout API listening on http://localhost:${env.port}`)
    console.log(`Supabase configured: ${isSupabaseConfigured() ? 'YES' : 'NO (fill server/.env)'}`)
  })
}
