import { Router } from 'express'
import { z } from 'zod'
import { isSupabaseConfigured } from '../config/env.js'
import { getSupabaseAdmin, requireSupabase } from '../config/supabase.js'
import { requireAdmin } from '../middleware/auth.js'
import { logAdminAction } from '../utils/audit.js'
import {
  calculateOrderTotals,
  FALLBACK_PRICING_CONFIG,
  fetchPricingConfigFromDb,
} from '../utils/pricing.js'

const router = Router()

const updatePricingSchema = z.object({
  paperRates: z.record(
    z.enum(['A4', 'A3', 'Legal']),
    z.object({
      bw: z.object({ single: z.number().min(0), double: z.number().min(0) }),
      color: z.object({ single: z.number().min(0), double: z.number().min(0) }),
    })
  ),
  bindingFees: z.record(z.string(), z.number().min(0)).optional(),
  deliveryFees: z.record(z.string(), z.number().min(0)).optional(),
  scanningFee: z.number().min(0).optional(),
  minOrderAmount: z.number().min(0).optional(),
})

router.get('/', async (_req, res) => {
  if (!isSupabaseConfigured()) {
    return res.json({ pricing: FALLBACK_PRICING_CONFIG, source: 'fallback' })
  }
  const supabase = getSupabaseAdmin()
  const pricing = await fetchPricingConfigFromDb(supabase)
  return res.json({ pricing, source: pricing.isSampleRates ? 'fallback' : 'supabase' })
})

router.get('/calculate', async (req, res) => {
  const pageCount = Math.max(1, Math.min(2000, Number(req.query.pageCount) || 1))
  const copies = Math.max(1, Math.min(500, Number(req.query.copies) || 1))
  const printType = req.query.printType === 'color' ? 'color' : 'bw'
  const paperSize = ['A4', 'A3', 'Legal'].includes(req.query.paperSize) ? req.query.paperSize : 'A4'
  const printSides = req.query.printSides === 'double' ? 'double' : 'single'
  const binding = String(req.query.binding || 'none')
  const deliveryType = req.query.deliveryType === 'delivery' ? 'delivery' : 'pickup'
  const deliveryZone = ['near', 'mid', 'far'].includes(req.query.deliveryZone) ? req.query.deliveryZone : 'near'

  const pricing = isSupabaseConfigured()
    ? await fetchPricingConfigFromDb(getSupabaseAdmin())
    : FALLBACK_PRICING_CONFIG

  const breakdown = calculateOrderTotals(
    [{ pageCount, copies, printType, paperSize, printSides, binding }],
    deliveryType,
    deliveryZone,
    pricing
  )

  return res.json({ breakdown, source: pricing.isSampleRates ? 'fallback' : 'supabase' })
})

router.put('/', requireSupabase, requireAdmin, async (req, res) => {
  const parsed = updatePricingSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid pricing configuration.', details: parsed.error.flatten() })
  }

  const supabase = getSupabaseAdmin()
  const rows = []
  for (const [paperSize, modes] of Object.entries(parsed.data.paperRates)) {
    for (const [printType, sides] of Object.entries(modes)) {
      for (const [printSides, pricePerPage] of Object.entries(sides)) {
        rows.push({
          paper_size: paperSize,
          print_type: printType,
          print_sides: printSides,
          price_per_page: Number(pricePerPage),
          active: true,
          updated_at: new Date().toISOString(),
        })
      }
    }
  }

  const { error: rateErr } = await supabase
    .from('pricing')
    .upsert(rows, { onConflict: 'print_type,paper_size,print_sides' })
  if (rateErr) return res.status(500).json({ error: rateErr.message })

  const feeRows = []
  for (const [code, amount] of Object.entries(parsed.data.bindingFees || {})) {
    feeRows.push({ category: 'binding', code, label: code, amount: Number(amount), active: true })
  }
  for (const [code, amount] of Object.entries(parsed.data.deliveryFees || {})) {
    feeRows.push({ category: 'delivery', code, label: code, amount: Number(amount), active: true })
  }
  if (parsed.data.scanningFee !== undefined) {
    feeRows.push({
      category: 'scanning',
      code: 'scan_per_page',
      label: 'Document Scanning (per page)',
      amount: Number(parsed.data.scanningFee),
      active: true,
    })
  }
  if (parsed.data.minOrderAmount !== undefined) {
    feeRows.push({
      category: 'order',
      code: 'min_order',
      label: 'Minimum Order Amount',
      amount: Number(parsed.data.minOrderAmount),
      active: true,
    })
  }
  if (feeRows.length > 0) {
    await supabase.from('service_fees').upsert(feeRows, { onConflict: 'code' })
  }

  await logAdminAction(supabase, req.user.id, 'update_pricing', 'pricing', 'global', {
    scanningFee: parsed.data.scanningFee,
    minOrderAmount: parsed.data.minOrderAmount,
  })

  const updated = await fetchPricingConfigFromDb(supabase)
  return res.json({ pricing: updated })
})

export default router
