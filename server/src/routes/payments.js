import crypto from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { env, isRazorpayConfigured, isSupabaseConfigured } from '../config/env.js'
import { getSupabaseAdmin, requireSupabase } from '../config/supabase.js'
import { optionalAuth } from '../middleware/auth.js'
import { orderLimiter } from '../middleware/rateLimit.js'
import { fetchShopSettings } from '../utils/geo.js'
import { issueOrderOtp } from '../utils/otp.js'
import {
  createRazorpayOrder,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../utils/razorpay.js'

const router = Router()

const createPaymentOrderSchema = z.object({
  orderId: z.string().trim().min(3).max(80),
  idempotencyKey: z.string().trim().min(4).max(100).optional(),
})

const verifySchema = z.object({
  orderId: z.string().trim().min(3).max(80),
  razorpayOrderId: z.string().trim().min(3).max(120),
  razorpayPaymentId: z.string().trim().min(3).max(120),
  razorpaySignature: z.string().trim().min(10).max(200),
})

const offlineSchema = z.object({
  orderId: z.string().trim().min(3).max(80),
  method: z.enum(['pay_at_shop', 'cash_on_delivery']),
})

const failureSchema = z.object({
  orderId: z.string().trim().min(3).max(80),
  razorpayOrderId: z.string().trim().max(120).optional().default(''),
  reason: z.string().trim().max(300).optional().default('cancelled_or_failed'),
})

async function findOrderByIdOrNumber(supabase, idParam) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idParam)
  const q = supabase.from('print_orders').select('*')
  const { data } = isUuid
    ? await q.eq('id', idParam).maybeSingle()
    : await q.eq('order_number', idParam.toUpperCase()).maybeSingle()
  return data
}

/**
 * Public-safe gateway configuration (NEVER exposes API secrets).
 */
router.get('/config', async (_req, res) => {
  const configured = isRazorpayConfigured()
  const shop = isSupabaseConfigured()
    ? await fetchShopSettings(getSupabaseAdmin())
    : {
        cod_enabled: true,
        pay_at_shop_enabled: true,
        estimated_prep_minutes: 25,
      }

  const methods = []
  if (configured) {
    methods.push('upi', 'card', 'netbanking', 'wallet')
  }
  if (shop.pay_at_shop_enabled !== false) methods.push('pay_at_shop')
  if (shop.cod_enabled !== false) methods.push('cash_on_delivery')

  return res.json({
    razorpayConfigured: configured,
    mode: env.razorpayKeyId.startsWith('rzp_live_') && env.allowLivePayments ? 'live' : 'test',
    keyId: configured ? env.razorpayKeyId : null,
    supportedMethods: methods,
    codEnabled: shop.cod_enabled !== false,
    payAtShopEnabled: shop.pay_at_shop_enabled !== false,
    estimatedPrepMinutes: Number(shop.estimated_prep_minutes || 25),
  })
})

/**
 * Creates a Razorpay test-mode order using ONLY the backend-calculated `print_orders.total_amount`.
 */
router.post('/create-order', orderLimiter, requireSupabase, optionalAuth, async (req, res) => {
  if (!isRazorpayConfigured()) {
    return res.status(503).json({
      error:
        'Razorpay test gateway is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (test keys) in server/.env.',
      code: 'RAZORPAY_NOT_CONFIGURED',
    })
  }

  const parsed = createPaymentOrderSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payment order request.' })
  }

  const supabase = getSupabaseAdmin()
  const order = await findOrderByIdOrNumber(supabase, parsed.data.orderId)
  if (!order) return res.status(404).json({ error: 'Order not found.' })

  // Block duplicate payment for already paid orders
  if (order.payment_status === 'paid') {
    return res.status(409).json({ error: 'This order has already been paid.' })
  }
  if (order.order_status === 'cancelled') {
    return res.status(400).json({ error: 'Cannot pay for a cancelled order.' })
  }

  // Enforce ownership for logged-in orders
  if (order.user_id && req.user?.id !== order.user_id && req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'You do not have permission to pay for this order.' })
  }

  // Authoritative server total converted to paise (NEVER trusts client amount!)
  const amountPaise = Math.round(Number(order.total_amount) * 100)
  if (amountPaise <= 0) {
    return res.status(400).json({ error: 'Order total must be greater than zero.' })
  }

  // Reuse existing pending Razorpay order if idempotent retry matches
  const idempotencyKey =
    (req.headers['idempotency-key'] || parsed.data.idempotencyKey || `pay-${order.id}`).toString().slice(0, 100)

  const { data: existingPay } = await supabase
    .from('payments')
    .select('razorpay_order_id, amount, payment_status')
    .eq('order_id', order.id)
    .eq('gateway', 'razorpay')
    .eq('payment_status', 'pending')
    .not('razorpay_order_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (existingPay?.razorpay_order_id && Number(existingPay.amount) === Number(order.total_amount)) {
    return res.json({
      razorpayOrderId: existingPay.razorpay_order_id,
      amount: amountPaise,
      currency: 'INR',
      keyId: env.razorpayKeyId,
      orderNumber: order.order_number,
      reused: true,
    })
  }

  try {
    const rzpOrder = await createRazorpayOrder({
      amountPaise,
      receipt: order.order_number,
      notes: { orderNumber: order.order_number, orderId: order.id },
    })

    await supabase.from('payments').insert({
      order_id: order.id,
      gateway: 'razorpay',
      currency: 'INR',
      amount: Number(order.total_amount),
      payment_status: 'pending',
      payment_method: 'razorpay',
      razorpay_order_id: rzpOrder.id,
      idempotency_key: `${idempotencyKey}-${crypto.randomBytes(2).toString('hex')}`,
    })

    return res.status(201).json({
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: env.razorpayKeyId,
      orderNumber: order.order_number,
    })
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Payment gateway unavailable.' })
  }
})

/**
 * Verifies Razorpay HMAC-SHA256 signature on the backend before marking any order PAID.
 */
router.post('/verify', orderLimiter, requireSupabase, optionalAuth, async (req, res) => {
  if (!isRazorpayConfigured()) {
    return res.status(503).json({ error: 'Payment gateway not configured.' })
  }

  const parsed = verifySchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Missing required payment verification fields.' })
  }

  const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data
  const supabase = getSupabaseAdmin()
  const order = await findOrderByIdOrNumber(supabase, orderId)
  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.user_id && req.user?.id !== order.user_id && req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'You do not have permission to verify this order payment.' })
  }

  // Idempotent return if already verified
  if (order.payment_status === 'paid') {
    const { data: existing } = await supabase
      .from('payments')
      .select('id, payment_reference, razorpay_payment_id, payment_status, payment_method, amount, verified_at')
      .eq('order_id', order.id)
      .eq('payment_status', 'paid')
      .maybeSingle()
    return res.json({ verified: true, payment: existing, duplicatePrevented: true })
  }

  // Ensure Razorpay order belongs to this FastPrintout order
  const { data: paymentRow } = await supabase
    .from('payments')
    .select('id, amount, razorpay_order_id')
    .eq('order_id', order.id)
    .eq('razorpay_order_id', razorpayOrderId)
    .maybeSingle()

  if (!paymentRow) {
    return res.status(400).json({ error: 'Payment order mismatch detected.' })
  }
  if (Math.round(Number(paymentRow.amount) * 100) !== Math.round(Number(order.total_amount) * 100)) {
    return res.status(400).json({ error: 'Payment amount mismatch detected.' })
  }

  const valid = verifyRazorpayPaymentSignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  })

  if (!valid) {
    await supabase
      .from('payments')
      .update({ payment_status: 'failed', failure_reason: 'invalid_signature' })
      .eq('id', paymentRow.id)
    return res.status(400).json({ verified: false, error: 'Invalid payment signature.' })
  }

  const verifiedAt = new Date().toISOString()
  const { data: updatedPay } = await supabase
    .from('payments')
    .update({
      payment_status: 'paid',
      payment_reference: razorpayPaymentId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
      verified_at: verifiedAt,
      failure_reason: '',
    })
    .eq('id', paymentRow.id)
    .select('id, payment_reference, razorpay_payment_id, payment_status, payment_method, amount, verified_at')
    .single()

  await supabase
    .from('print_orders')
    .update({ payment_status: 'paid' })
    .eq('id', order.id)

  // Issue unique FP Order ID + cryptographically secure hashed 6-digit OTP on verified payment
  const otpInfo = await issueOrderOtp(supabase, { ...order, payment_status: 'paid' })

  return res.json({
    verified: true,
    payment: updatedPay,
    orderNumber: otpInfo.orderNumber,
    otp: otpInfo.otp,
    otpExpiresAt: otpInfo.expiresAt,
  })
})

/**
 * Selects admin-enabled offline payment method (stays `pending`, never marked `paid`).
 */
router.post('/mark-offline', orderLimiter, requireSupabase, optionalAuth, async (req, res) => {
  const parsed = offlineSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid offline payment method.' })

  const supabase = getSupabaseAdmin()
  const shop = await fetchShopSettings(supabase)
  if (parsed.data.method === 'cash_on_delivery' && shop.cod_enabled === false) {
    return res.status(403).json({ error: 'Cash on delivery is currently disabled.' })
  }
  if (parsed.data.method === 'pay_at_shop' && shop.pay_at_shop_enabled === false) {
    return res.status(403).json({ error: 'Pay at shop is currently disabled.' })
  }

  const order = await findOrderByIdOrNumber(supabase, parsed.data.orderId)
  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.user_id && req.user?.id !== order.user_id && req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'You do not have permission to modify this order payment.' })
  }
  if (order.payment_status === 'paid') {
    return res.status(409).json({ error: 'Order is already paid.' })
  }

  await supabase
    .from('payments')
    .update({ payment_method: parsed.data.method, gateway: 'offline', payment_status: 'pending' })
    .eq('order_id', order.id)
    .eq('payment_status', 'pending')

  return res.json({ ok: true, method: parsed.data.method, paymentStatus: 'pending' })
})

/**
 * Records failed or cancelled payment attempts cleanly (never marks order paid).
 */
router.post('/record-failure', orderLimiter, requireSupabase, optionalAuth, async (req, res) => {
  const parsed = failureSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid failure payload.' })

  const supabase = getSupabaseAdmin()
  const order = await findOrderByIdOrNumber(supabase, parsed.data.orderId)
  if (!order || order.payment_status === 'paid') return res.json({ ok: true })
  if (order.user_id && req.user?.id !== order.user_id && req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied.' })
  }

  if (parsed.data.razorpayOrderId) {
    await supabase
      .from('payments')
      .update({
        payment_status: 'failed',
        failure_reason: parsed.data.reason,
      })
      .eq('order_id', order.id)
      .eq('razorpay_order_id', parsed.data.razorpayOrderId)
      .neq('payment_status', 'paid')
  }

  return res.json({ ok: true })
})

/**
 * Secure Razorpay webhook endpoint (expects raw Buffer body for HMAC signature verification).
 */
router.post('/webhook', requireSupabase, async (req, res) => {
  const signature = req.headers['x-razorpay-signature']
  const rawBody = req.rawBody || (Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {})))

  if (!verifyRazorpayWebhookSignature({ rawBody, signature })) {
    return res.status(401).json({ error: 'Invalid webhook signature.' })
  }

  let payload
  try {
    payload = JSON.parse(rawBody.toString('utf8'))
  } catch {
    return res.status(400).json({ error: 'Malformed webhook payload.' })
  }

  const eventId = String(req.headers['x-razorpay-event-id'] || payload.id || `${payload.event}-${payload?.payload?.payment?.entity?.id || Date.now()}`)
  const eventType = String(payload.event || '')
  const entity = payload?.payload?.payment?.entity || payload?.payload?.refund?.entity || {}
  const rzpOrderId = String(entity.order_id || '')
  const rzpPaymentId = String(entity.id || entity.payment_id || '')

  const supabase = getSupabaseAdmin()

  // Deduplicate webhook events safely
  const { data: seen } = await supabase
    .from('payment_webhook_events')
    .select('id')
    .eq('event_id', eventId)
    .maybeSingle()

  if (seen) {
    return res.json({ ok: true, duplicate: true })
  }

  await supabase.from('payment_webhook_events').insert({
    event_id: eventId,
    event_type: eventType,
    razorpay_order_id: rzpOrderId,
    razorpay_payment_id: rzpPaymentId,
    status: 'processed',
  })

  if (eventType === 'payment.captured' && rzpOrderId) {
    const { data: payRow } = await supabase
      .from('payments')
      .select('id, order_id, amount')
      .eq('razorpay_order_id', rzpOrderId)
      .maybeSingle()

    if (payRow && Math.round(Number(payRow.amount) * 100) === Number(entity.amount)) {
      await supabase
        .from('payments')
        .update({
          payment_status: 'paid',
          payment_reference: rzpPaymentId,
          razorpay_payment_id: rzpPaymentId,
          verified_at: new Date().toISOString(),
        })
        .eq('id', payRow.id)
      const { data: paidOrder } = await supabase
        .from('print_orders')
        .update({ payment_status: 'paid' })
        .eq('id', payRow.order_id)
        .select('*')
        .single()

      if (paidOrder && !paidOrder.otp_hash) {
        await issueOrderOtp(supabase, paidOrder).catch(() => {})
      }
    }
  } else if (eventType === 'payment.failed' && rzpOrderId) {
    await supabase
      .from('payments')
      .update({
        payment_status: 'failed',
        failure_reason: String(entity.error_description || 'payment_failed').slice(0, 250),
      })
      .eq('razorpay_order_id', rzpOrderId)
      .neq('payment_status', 'paid')
  } else if (eventType === 'refund.processed' && rzpPaymentId) {
    const { data: payRow } = await supabase
      .from('payments')
      .update({
        payment_status: 'refunded',
        refund_reference: String(entity.id || ''),
      })
      .eq('razorpay_payment_id', rzpPaymentId)
      .select('order_id')
      .maybeSingle()

    if (payRow?.order_id) {
      await supabase
        .from('print_orders')
        .update({ payment_status: 'refunded' })
        .eq('id', payRow.order_id)
    }
  }

  return res.json({ ok: true })
})

router.get('/order/:orderId', requireSupabase, optionalAuth, async (req, res) => {
  const supabase = getSupabaseAdmin()
  const order = await findOrderByIdOrNumber(supabase, req.params.orderId)
  if (!order) return res.status(404).json({ error: 'Order not found.' })

  if (order.user_id && req.user?.id !== order.user_id && req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied.' })
  }

  const { data: payments } = await supabase
    .from('payments')
    .select('id, amount, currency, gateway, payment_method, payment_status, payment_reference, razorpay_order_id, razorpay_payment_id, refund_reference, verified_at, created_at')
    .eq('order_id', order.id)
    .order('created_at', { ascending: false })

  return res.json({ payments: payments || [] })
})

export default router
