import { Router } from 'express'
import { z } from 'zod'
import { getSupabaseAdmin, requireSupabase } from '../config/supabase.js'
import { optionalAuth, requireAuth } from '../middleware/auth.js'
import { orderLimiter } from '../middleware/rateLimit.js'
import {
  calculateDistanceKm,
  deriveDeliveryZoneFromDistance,
  fetchShopSettings,
  isValidCoordinatePair,
} from '../utils/geo.js'
import { canTransitionStatus, generateOrderNumber } from '../utils/orderState.js'
import { calculateOrderTotals, fetchPricingConfigFromDb } from '../utils/pricing.js'

const router = Router()

const itemSchema = z.object({
  fileId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(200),
  printType: z.enum(['bw', 'color']),
  paperSize: z.enum(['A4', 'A3', 'Legal']),
  printSides: z.enum(['single', 'double']),
  orientation: z.enum(['portrait', 'landscape']).optional().default('portrait'),
  binding: z.enum(['none', 'staple', 'spiral', 'softcover']).optional().default('none'),
  copies: z.number().int().min(1).max(500),
  selectedPages: z.array(z.number().int().min(1)).min(1).max(2000),
  notes: z.string().max(500).optional().default(''),
})

const createOrderSchema = z.object({
  idempotencyKey: z.string().trim().min(6).max(100).optional(),
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(7).max(25),
  customerEmail: z.string().trim().email().optional().or(z.literal('')),
  deliveryType: z.enum(['pickup', 'delivery']),
  deliveryZone: z.enum(['near', 'mid', 'far']).optional().default('near'),
  deliveryAddress: z.string().max(500).optional().default(''),
  addressId: z.string().uuid().nullable().optional(),
  pickupSlot: z.string().max(80).optional().default(''),
  deliveryLat: z.number().min(-90).max(90).nullable().optional(),
  deliveryLng: z.number().min(-180).max(180).nullable().optional(),
  notes: z.string().max(500).optional().default(''),
  items: z.array(itemSchema).min(1).max(20),
})

router.post('/', orderLimiter, requireSupabase, requireAuth, async (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid order details.', details: parsed.error.flatten() })
  }

  const data = parsed.data
  if (data.deliveryType === 'delivery' && data.deliveryAddress.trim().length < 5) {
    return res.status(400).json({ error: 'Please provide a complete delivery address.' })
  }

  const supabase = getSupabaseAdmin()

  // Prevent duplicate order submissions using idempotency key
  const idempotencyKey = (req.headers['idempotency-key'] || data.idempotencyKey || '').toString().trim() || null
  if (idempotencyKey) {
    const { data: existingOrder } = await supabase
      .from('print_orders')
      .select('*, print_files(id, original_filename, file_type, file_size, page_count, expires_at)')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle()

    if (existingOrder) {
      return res.status(200).json({ order: existingOrder, duplicatePrevented: true })
    }
  }

  // Server-side authoritative pricing & delivery zone verification (NEVER trust browser totals or spoofed zones)
  let verifiedZone = data.deliveryZone
  if (data.deliveryType === 'delivery' && isValidCoordinatePair(data.deliveryLat, data.deliveryLng)) {
    const shop = await fetchShopSettings(supabase)
    const distKm = calculateDistanceKm(shop.latitude, shop.longitude, data.deliveryLat, data.deliveryLng)
    verifiedZone = deriveDeliveryZoneFromDistance(distKm)
  }

  // Verify addressId belongs to caller if supplied
  let verifiedAddressId = null
  if (data.addressId && req.user?.id) {
    const { data: addr } = await supabase
      .from('addresses')
      .select('id, user_id')
      .eq('id', data.addressId)
      .maybeSingle()
    if (addr && addr.user_id === req.user.id) verifiedAddressId = addr.id
  }

  const pricingConfig = await fetchPricingConfigFromDb(supabase)
  const calcItems = data.items.map((item) => ({
    ...item,
    pageCount: item.selectedPages.length,
  }))
  const totals = calculateOrderTotals(calcItems, data.deliveryType, verifiedZone, pricingConfig)
  const primary = totals.items[0]

  const { data: fpOrderNum } = await supabase.rpc('generate_fp_order_number')
  const orderNumber = fpOrderNum ? String(fpOrderNum) : generateOrderNumber()
  const { data: created, error } = await supabase
    .from('print_orders')
    .insert({
      order_number: orderNumber,
      user_id: req.user?.id || null,
      guest_name: data.customerName,
      guest_phone: data.customerPhone,
      guest_email: data.customerEmail || req.user?.email || '',
      idempotency_key: idempotencyKey,
      print_type: primary.printType,
      paper_size: primary.paperSize,
      print_sides: primary.printSides,
      orientation: primary.orientation,
      binding: primary.binding,
      copies: primary.copies,
      selected_pages: primary.selectedPages,
      total_pages: totals.totalPages,
      items_breakdown: totals.items,
      printing_cost: totals.printingCost,
      duplex_savings: totals.duplexSavings,
      binding_cost: totals.bindingCost,
      delivery_fee: totals.deliveryFee,
      total_amount: totals.totalAmount,
      order_status: 'received',
      handover_type: data.deliveryType === 'delivery' ? 'delivery' : 'pickup',
      handover_status: 'awaiting_customer',
      delivery_type: data.deliveryType,
      delivery_zone: verifiedZone,
      delivery_address: data.deliveryType === 'delivery' ? data.deliveryAddress.trim() : '',
      address_id: verifiedAddressId,
      pickup_slot: data.deliveryType === 'pickup' ? data.pickupSlot.trim() : '',
      delivery_lat: data.deliveryType === 'delivery' ? (data.deliveryLat ?? null) : null,
      delivery_lng: data.deliveryType === 'delivery' ? (data.deliveryLng ?? null) : null,
      notes: data.notes.trim(),
    })
    .select('*')
    .single()

  if (error) {
    return res.status(500).json({ error: error.message })
  }

  // Associate any uploaded print_files belonging to this user or guest
  const fileIds = data.items.map((i) => i.fileId).filter(Boolean)
  if (fileIds.length > 0) {
    let linkQuery = supabase
      .from('print_files')
      .update({ order_id: created.id })
      .in('id', fileIds)
      .is('order_id', null)
    if (req.user?.id) {
      linkQuery = linkQuery.eq('user_id', req.user.id)
    } else {
      linkQuery = linkQuery.is('user_id', null)
    }
    await linkQuery
  }

  // Record pending payment placeholder (payment gateway comes in next phase)
  await supabase.from('payments').insert({
    order_id: created.id,
    amount: totals.totalAmount,
    payment_status: 'pending',
    payment_method: data.deliveryType === 'delivery' ? 'cash_on_delivery' : 'pay_on_pickup',
  })

  return res.status(201).json({ order: created })
})

const SAFE_ORDER_SELECT =
  'id, order_number, user_id, guest_name, guest_phone, guest_email, print_type, paper_size, print_sides, orientation, binding, copies, selected_pages, total_pages, items_breakdown, printing_cost, duplex_savings, binding_cost, delivery_fee, total_amount, order_status, payment_status, estimated_prep_minutes, delivery_type, delivery_zone, delivery_address, pickup_slot, delivery_lat, delivery_lng, handover_type, handover_status, otp_verified_at, otp_expires_at, notes, created_at, updated_at, print_files(id, original_filename, file_type, file_size, page_count, expires_at)'

router.get('/', requireSupabase, requireAuth, async (req, res) => {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('print_orders')
    .select(SAFE_ORDER_SELECT)
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false })

  if (error) return res.status(500).json({ error: error.message })
  return res.json({ orders: data || [] })
})

router.get('/:id', requireSupabase, optionalAuth, async (req, res) => {
  const idParam = req.params.id.trim()
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idParam)
  const supabase = getSupabaseAdmin()

  const query = supabase
    .from('print_orders')
    .select(SAFE_ORDER_SELECT)
  const { data: order, error } = isUuid
    ? await query.eq('id', idParam).maybeSingle()
    : await query.eq('order_number', idParam.toUpperCase()).maybeSingle()

  if (error || !order) {
    return res.status(404).json({ error: 'Order not found.' })
  }

  const isOwner = req.user && order.user_id === req.user.id
  const isAdmin = req.user?.role === 'admin'

  // Owner & Admin receive full details; guest tracking lookup by order_number returns non-PII status view
  if (isOwner || isAdmin) {
    return res.json({ order })
  }

  if (!isUuid) {
    return res.json({
      order: {
        id: order.id,
        order_number: order.order_number,
        print_type: order.print_type,
        paper_size: order.paper_size,
        print_sides: order.print_sides,
        orientation: order.orientation,
        copies: order.copies,
        total_pages: order.total_pages,
        total_amount: order.total_amount,
        order_status: order.order_status,
        payment_status: order.payment_status,
        handover_status: order.handover_status,
        handover_type: order.handover_type,
        otp_verified_at: order.otp_verified_at,
        delivery_type: order.delivery_type,
        created_at: order.created_at,
        updated_at: order.updated_at,
        items_breakdown: (order.items_breakdown || []).map((it) => ({
          name: it.name,
          pageCount: it.pageCount,
          copies: it.copies,
          paperSize: it.paperSize,
          printType: it.printType,
        })),
      },
    })
  }

  return res.status(403).json({ error: 'You do not have permission to view this order.' })
})

router.patch('/:id/cancel', requireSupabase, requireAuth, async (req, res) => {
  const supabase = getSupabaseAdmin()
  const { data: order, error } = await supabase
    .from('print_orders')
    .select('id, user_id, order_status')
    .eq('id', req.params.id)
    .maybeSingle()

  if (error || !order) {
    return res.status(404).json({ error: 'Order not found.' })
  }

  if (order.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'You do not have permission to cancel this order.' })
  }

  if (!canTransitionStatus(order.order_status, 'cancelled')) {
    return res.status(400).json({ error: `Cannot cancel order in "${order.order_status}" status.` })
  }

  const { data: updated, error: updErr } = await supabase
    .from('print_orders')
    .update({ order_status: 'cancelled' })
    .eq('id', order.id)
    .select('*')
    .single()

  if (updErr) return res.status(500).json({ error: updErr.message })
  return res.json({ order: updated })
})

export default router
