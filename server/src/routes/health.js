import { Router } from 'express'
import { env, isSupabaseConfigured } from '../config/env.js'

const router = Router()

router.get('/', (_req, res) => {
  res.json({
    ok: true,
    service: 'FastPrintout API',
    environment: env.nodeEnv,
    supabaseConfigured: isSupabaseConfigured(),
    storageBucket: env.storageBucket,
    timestamp: new Date().toISOString(),
  })
})

export default router
