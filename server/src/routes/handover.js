import { Router } from 'express'
import { z } from 'zod'
import { getSupabaseAdmin, requireSupabase } from '../config/supabase.js'
import { requireAdmin, requireAuth, requireStaff } from '../middleware/auth.js'
import { authLimiter } from '../middleware/rateLimit.js'
import { logAdminAction } from '../utils/audit.js'
import {
  decryptOtpForOwner,
  isOrderReadyForHandover,
  issueOrderOtp,
  MAX_OTP_ATTEMPTS,
  OTP_BLOCK_MINUTES,
  verifyOtpHash,
} from '../utils/otp.js'

const router = Router()

const verifySchema = z.object({
  orderId: z.string().trim().min(3).max(80),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be exactly 6 digits.'),
})

const regenerateSchema = z.object({
  orderId: z.string().trim().min(3).max(80),
})

const assignSchema = z.object({
  staffId: z.string().uuid().nullable(),
})

function maskPhone(phone = '') {
  const digits = String(phone).replace(/\D/g, '')
  if (digits.length < 4) return '••••'
  return `••••••${digits.slice(-4)}`
}

async function findOrder(supabase, idParam) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idParam)
  const q = supabase
    .from('print_orders')
    .select(
      'id, order_number, user_id, guest_name, guest_phone, print_type, paper_size, print_sides, copies, total_pages, total_amount, order_status, payment_status, delivery_type, delivery_address, pickup_slot, otp_hash, otp_ciphertext, otp_expires_at, otp_verified_at, otp_consumed_at, verification_attempts, verification_blocked_until, verified_by_admin_id, assigned_staff_id, handover_type, handover_status, created_at, updated_at'
    )
  const { data } = isUuid
    ? await q.eq('id', idParam).maybeSingle()
    : await q.eq('order_number', String(idParam).trim().toUpperCase()).maybeSingle()
  return data
}

/**
 * Strips sensitive OTP hashes/ciphertexts before returning order metadata to staff.
 */
function sanitizeStaffOrder(order) {
  const remainingAttempts = Math.max(0, MAX_OTP_ATTEMPTS - Number(order.verification_attempts || 0))
  const blocked =
    order.verification_blocked_until && new Date(order.verification_blocked_until) > new Date()
  const expired =
    order.otp_expires_at && new Date(order.otp_expires_at) <= new Date() && !order.otp_consumed_at

  return {
    id: order.id,
    orderNumber: order.order_number,
    customerName: order.guest_name,
    customerPhoneMasked: maskPhone(order.guest_phone),
    printType: order.print_type,
    paperSize: order.paper_size,
    printSides: order.print_sides,
    copies: order.copies,
    totalPages: order.total_pages,
    totalAmount: Number(order.total_amount || 0),
    orderStatus: order.order_status,
    paymentStatus: order.payment_status,
    deliveryType: order.delivery_type,
    deliveryAddress: order.delivery_address,
    pickupSlot: order.pickup_slot,
    handoverType: order.handover_type || order.delivery_type,
    handoverStatus: order.handover_status || 'awaiting_customer',
    readyForHandover: isOrderReadyForHandover(order),
    otpIssued: Boolean(order.otp_hash),
    otpConsumedAt: order.otp_consumed_at,
    otpVerifiedAt: order.otp_verified_at,
    otpExpiresAt: order.otp_expires_at,
    otpExpired: Boolean(expired),
    verificationAttempts: Number(order.verification_attempts || 0),
    remainingAttempts,
    verificationBlockedUntil: blocked ? order.verification_blocked_until : null,
    assignedStaffId: order.assigned_staff_id,
    createdAt: order.created_at,
  }
}

/**
 * Authenticated order OWNER retrieves their active handover OTP securely.
 * Public tracking and admin/staff accounts can NEVER call this for another customer's order.
 */
router.get('/my-otp/:orderId', requireSupabase, requireAuth, async (req, res) => {
  const supabase = getSupabaseAdmin()
  const order = await findOrder(supabase, req.params.orderId)
  if (!order) return res.status(404).json({ error: 'Order not found.' })

  if (order.user_id !== req.user.id) {
    return res.status(403).json({ error: 'Only the order owner can view their handover OTP.' })
  }

  if (order.payment_status !== 'paid') {
    return res.status(400).json({
      error: 'OTP is generated only after verified successful payment.',
      otpAvailable: false,
    })
  }

  if (order.otp_consumed_at || order.handover_status === 'received_by_customer') {
    return res.json({
      orderId: order.id,
      orderNumber: order.order_number,
      otp: null,
      consumed: true,
      handoverStatus: order.handover_status,
      verifiedAt: order.otp_verified_at,
    })
  }

  const expired = order.otp_expires_at && new Date(order.otp_expires_at) <= new Date()
  const otp = expired ? null : decryptOtpForOwner(order.otp_ciphertext)

  return res.json({
    orderId: order.id,
    orderNumber: order.order_number,
    otp,
    expired: Boolean(expired),
    consumed: false,
    expiresAt: order.otp_expires_at,
    handoverStatus: order.handover_status,
  })
})

/**
 * Staff queue: Admins see active handover orders; Delivery staff see ONLY their assigned delivery orders.
 */
router.get('/assigned', requireSupabase, requireStaff, async (req, res) => {
  const supabase = getSupabaseAdmin()
  let query = supabase
    .from('print_orders')
    .select(
      'id, order_number, user_id, guest_name, guest_phone, print_type, paper_size, print_sides, copies, total_pages, total_amount, order_status, payment_status, delivery_type, delivery_address, pickup_slot, otp_hash, otp_expires_at, otp_verified_at, otp_consumed_at, verification_attempts, verification_blocked_until, verified_by_admin_id, assigned_staff_id, handover_type, handover_status, created_at, updated_at'
    )
    .neq('order_status', 'cancelled')
    .order('updated_at', { ascending: false })
    .limit(100)

  if (req.user.role === 'delivery') {
    query = query.eq('delivery_type', 'delivery').eq('assigned_staff_id', req.user.id)
  }

  const { data, error } = await query
  if (error) return res.status(500).json({ error: error.message })

  return res.json({ orders: (data || []).map(sanitizeStaffOrder) })
})

/**
 * Staff Order ID lookup for handover verification (never returns OTP hash or value).
 */
router.get('/lookup/:orderNumber', requireSupabase, requireStaff, async (req, res) => {
  const supabase = getSupabaseAdmin()
  const order = await findOrder(supabase, req.params.orderNumber)
  if (!order) return res.status(404).json({ error: 'Order not found.' })

  // Delivery staff may only inspect delivery orders assigned to them
  if (req.user.role === 'delivery') {
    if (order.delivery_type !== 'delivery' || order.assigned_staff_id !== req.user.id) {
      return res.status(403).json({ error: 'You are not authorized to access this order.' })
    }
  }

  const { data: history } = await supabase
    .from('order_handover_history')
    .select('id, event_type, result, handover_type, note, created_at')
    .eq('order_id', order.id)
    .order('created_at', { ascending: false })
    .limit(20)

  return res.json({
    order: sanitizeStaffOrder(order),
    history: history || [],
  })
})

/**
 * Backend OTP verification endpoint (atomic consumption, 5-attempt lockout, 30-min expiry).
 */
router.post('/verify', authLimiter, requireSupabase, requireStaff, async (req, res) => {
  const parsed = verifySchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter a valid Order ID and 6-digit numeric OTP.' })
  }

  const supabase = getSupabaseAdmin()
  const order = await findOrder(supabase, parsed.data.orderId)
  if (!order) return res.status(404).json({ error: 'Order not found.' })

  // Role authorization check
  if (req.user.role === 'delivery') {
    if (order.delivery_type !== 'delivery' || order.assigned_staff_id !== req.user.id) {
      return res.status(403).json({ error: 'Only assigned delivery staff can verify this delivery order.' })
    }
  }

  const handoverType = order.handover_type || order.delivery_type || 'pickup'

  if (order.order_status === 'cancelled') {
    return res.status(400).json({ error: 'Cancelled orders cannot be handed over.' })
  }
  if (order.payment_status !== 'paid') {
    return res.status(400).json({ error: 'Payment must be verified as PAID before handover verification.' })
  }
  if (!isOrderReadyForHandover(order)) {
    return res.status(400).json({
      error:
        handoverType === 'delivery'
          ? 'Order must be marked Out for Delivery before handover verification.'
          : 'Order must be marked Ready for Collection before handover verification.',
    })
  }
  if (order.otp_consumed_at || order.handover_status === 'received_by_customer') {
    return res.status(409).json({ error: 'This OTP has already been used. Handover is already complete.' })
  }
  if (!order.otp_hash) {
    return res.status(400).json({ error: 'No active OTP exists for this order.' })
  }

  // Temporary lockout check after 5 incorrect attempts
  if (order.verification_blocked_until && new Date(order.verification_blocked_until) > new Date()) {
    await supabase.from('order_handover_history').insert({
      order_id: order.id,
      order_number: order.order_number,
      staff_id: req.user.id,
      handover_type: handoverType,
      event_type: 'otp_verify_blocked',
      result: 'blocked',
      note: 'Temporarily blocked after repeated invalid attempts',
    })
    return res.status(429).json({
      error: 'Verification is temporarily blocked due to repeated failed attempts. Please try again later.',
      blockedUntil: order.verification_blocked_until,
    })
  }

  // Expiration check
  if (order.otp_expires_at && new Date(order.otp_expires_at) <= new Date()) {
    await supabase.from('order_handover_history').insert({
      order_id: order.id,
      order_number: order.order_number,
      staff_id: req.user.id,
      handover_type: handoverType,
      event_type: 'otp_verify_expired',
      result: 'expired',
      note: 'OTP expired before handover',
    })
    return res.status(400).json({ error: 'This OTP has expired. An administrator can issue a fresh OTP.' })
  }

  // Constant-time scrypt check
  const matches = verifyOtpHash(parsed.data.otp, order.otp_hash)
  if (!matches) {
    const nextAttempts = Number(order.verification_attempts || 0) + 1
    const shouldBlock = nextAttempts >= MAX_OTP_ATTEMPTS
    const blockedUntil = shouldBlock
      ? new Date(Date.now() + OTP_BLOCK_MINUTES * 60 * 1000).toISOString()
      : null

    await supabase
      .from('print_orders')
      .update({
        verification_attempts: nextAttempts,
        verification_blocked_until: blockedUntil,
      })
      .eq('id', order.id)

    await supabase.from('order_handover_history').insert({
      order_id: order.id,
      order_number: order.order_number,
      staff_id: req.user.id,
      handover_type: handoverType,
      event_type: shouldBlock ? 'otp_locked_out' : 'otp_verify_failed',
      result: shouldBlock ? 'blocked' : 'failed',
      note: `Attempt ${nextAttempts}/${MAX_OTP_ATTEMPTS}`,
    })

    return res.status(400).json({
      error: shouldBlock
        ? `Maximum attempts reached. Verification blocked for ${OTP_BLOCK_MINUTES} minutes.`
        : `Incorrect OTP. ${MAX_OTP_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
      remainingAttempts: Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts),
      blockedUntil,
    })
  }

  // Atomic single-use consumption via PostgreSQL function (prevents duplicate handover race conditions)
  const { data: consumed, error: rpcErr } = await supabase.rpc('consume_order_handover_otp', {
    p_order_id: order.id,
    p_staff_id: req.user.id,
  })

  if (rpcErr || !consumed) {
    return res.status(409).json({
      error: 'OTP was already consumed or expired during verification.',
    })
  }

  const verifiedAt = new Date().toISOString()
  await supabase.from('order_handover_history').insert({
    order_id: order.id,
    order_number: order.order_number,
    staff_id: req.user.id,
    handover_type: handoverType,
    event_type: 'handover_completed',
    result: 'success',
    note: 'OTP verified and order marked Received by Customer',
  })

  await supabase.from('order_status_history').insert({
    order_id: order.id,
    from_status: order.order_status,
    to_status: 'completed',
    changed_by: req.user.id,
    note: 'Customer handover verified via OTP',
  })

  await logAdminAction(supabase, req.user.id, 'verify_handover_otp', 'order', order.order_number, {
    handoverType,
    staffRole: req.user.role,
  })

  return res.json({
    verified: true,
    orderNumber: order.order_number,
    handoverStatus: 'received_by_customer',
    orderStatus: 'completed',
    verifiedAt,
    verifiedByStaffId: req.user.id,
  })
})

/**
 * Admin-only regeneration when an order's OTP has expired before customer collection/delivery.
 */
router.post('/regenerate', requireSupabase, requireAdmin, async (req, res) => {
  const parsed = regenerateSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid order ID.' })

  const supabase = getSupabaseAdmin()
  const order = await findOrder(supabase, parsed.data.orderId)
  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.payment_status !== 'paid') {
    return res.status(400).json({ error: 'Cannot generate OTP for an unpaid order.' })
  }
  if (order.otp_consumed_at || order.handover_status === 'received_by_customer') {
    return res.status(409).json({ error: 'Order has already been handed over to the customer.' })
  }

  const issued = await issueOrderOtp(supabase, order, {
    forceRegenerate: true,
    readyNow: true,
  })

  await logAdminAction(supabase, req.user.id, 'regenerate_handover_otp', 'order', issued.orderNumber, {
    expiresAt: issued.expiresAt,
  })

  // Note: Never expose plaintext OTP to admins — customer retrieves it from their own account!
  return res.json({
    ok: true,
    orderNumber: issued.orderNumber,
    expiresAt: issued.expiresAt,
    message: 'A new OTP has been securely generated for the customer. They can view it in their Account page.',
  })
})

/**
 * Admin assigns a delivery staff member to a doorstep delivery order.
 */
router.patch('/assign/:orderId', requireSupabase, requireAdmin, async (req, res) => {
  const parsed = assignSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid staff assignment.' })

  const supabase = getSupabaseAdmin()
  const order = await findOrder(supabase, req.params.orderId)
  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.delivery_type !== 'delivery') {
    return res.status(400).json({ error: 'Only doorstep delivery orders can be assigned to delivery staff.' })
  }

  const { error } = await supabase
    .from('print_orders')
    .update({ assigned_staff_id: parsed.data.staffId })
    .eq('id', order.id)

  if (error) return res.status(500).json({ error: error.message })
  await logAdminAction(supabase, req.user.id, 'assign_delivery_staff', 'order', order.order_number, {
    staffId: parsed.data.staffId,
  })
  return res.json({ ok: true, assignedStaffId: parsed.data.staffId })
})

export default router
