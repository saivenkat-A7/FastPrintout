import { Router } from 'express'
import { z } from 'zod'
import { getSupabaseAdmin, requireSupabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

const addressSchema = z.object({
  customerName: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(25).optional().default(''),
  houseNumber: z.string().trim().min(1).max(100),
  village: z.string().trim().min(1).max(120),
  district: z.string().trim().min(1).max(120),
  state: z.string().trim().min(1).max(80).optional().default('Andhra Pradesh'),
  pinCode: z.string().trim().regex(/^\d{6}$/, 'PIN code must be 6 digits.').optional().or(z.literal('')),
  landmark: z.string().trim().max(180).optional().default(''),
  deliveryInstructions: z.string().trim().max(300).optional().default(''),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
})

router.get('/', requireSupabase, requireAuth, async (req, res) => {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('addresses')
    .select('*')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false })

  if (error) return res.status(500).json({ error: error.message })
  return res.json({ addresses: data || [] })
})

router.post('/', requireSupabase, requireAuth, async (req, res) => {
  const parsed = addressSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid address fields.', details: parsed.error.flatten() })
  }

  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('addresses')
    .insert({
      user_id: req.user.id,
      customer_name: parsed.data.customerName,
      phone: parsed.data.phone,
      house_number: parsed.data.houseNumber,
      village: parsed.data.village,
      district: parsed.data.district,
      state: parsed.data.state,
      pin_code: parsed.data.pinCode || '',
      landmark: parsed.data.landmark,
      delivery_instructions: parsed.data.deliveryInstructions,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
    })
    .select('*')
    .single()

  if (error) return res.status(500).json({ error: error.message })
  return res.status(201).json({ address: data })
})

router.put('/:id', requireSupabase, requireAuth, async (req, res) => {
  const parsed = addressSchema.partial().safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid address update.', details: parsed.error.flatten() })
  }

  const supabase = getSupabaseAdmin()
  const { data: existing } = await supabase
    .from('addresses')
    .select('id, user_id')
    .eq('id', req.params.id)
    .maybeSingle()

  if (!existing) return res.status(404).json({ error: 'Address not found.' })
  if (existing.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'You cannot modify another user address.' })
  }

  const updates = {}
  if (parsed.data.customerName !== undefined) updates.customer_name = parsed.data.customerName
  if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone
  if (parsed.data.houseNumber !== undefined) updates.house_number = parsed.data.houseNumber
  if (parsed.data.village !== undefined) updates.village = parsed.data.village
  if (parsed.data.district !== undefined) updates.district = parsed.data.district
  if (parsed.data.state !== undefined) updates.state = parsed.data.state
  if (parsed.data.pinCode !== undefined) updates.pin_code = parsed.data.pinCode
  if (parsed.data.landmark !== undefined) updates.landmark = parsed.data.landmark
  if (parsed.data.deliveryInstructions !== undefined) updates.delivery_instructions = parsed.data.deliveryInstructions
  if (parsed.data.latitude !== undefined) updates.latitude = parsed.data.latitude
  if (parsed.data.longitude !== undefined) updates.longitude = parsed.data.longitude

  const { data, error } = await supabase
    .from('addresses')
    .update(updates)
    .eq('id', existing.id)
    .select('*')
    .single()

  if (error) return res.status(500).json({ error: error.message })
  return res.json({ address: data })
})

router.delete('/:id', requireSupabase, requireAuth, async (req, res) => {
  const supabase = getSupabaseAdmin()
  const { data: existing } = await supabase
    .from('addresses')
    .select('id, user_id')
    .eq('id', req.params.id)
    .maybeSingle()

  if (!existing) return res.status(404).json({ error: 'Address not found.' })
  if (existing.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'You cannot delete another user address.' })
  }

  await supabase.from('addresses').delete().eq('id', existing.id)
  return res.json({ ok: true })
})

export default router
