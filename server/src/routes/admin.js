import { Router } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import { getSupabaseAdmin, requireSupabase } from '../config/supabase.js'
import { requireAdmin } from '../middleware/auth.js'
import { logAdminAction } from '../utils/audit.js'
import { fetchShopSettings } from '../utils/geo.js'
import { ALL_STATUSES, canTransitionStatus } from '../utils/orderState.js'
import { startReadyHandoverExpiry } from '../utils/otp.js'
import { purgeExpiredDocuments } from '../utils/retention.js'

const router = Router()

const statusSchema = z.object({
  status: z.enum(ALL_STATUSES),
  note: z.string().max(240).optional().default(''),
})

const customerStatusSchema = z.object({
  isDisabled: z.boolean(),
})

const processedSchema = z.object({
  processed: z.boolean(),
})

const shopSettingsSchema = z.object({
  shop_name: z.string().trim().min(2).max(120),
  shop_address: z.string().trim().min(5).max(300),
  hours: z.string().trim().min(2).max(120),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  max_delivery_km: z.number().min(1).max(100),
  delivery_enabled: z.boolean().optional().default(true),
  cod_enabled: z.boolean().optional().default(true),
  pay_at_shop_enabled: z.boolean().optional().default(true),
  estimated_prep_minutes: z.number().int().min(5).max(480).optional().default(25),
  retention_hours: z.number().int().min(1).max(720).optional().default(72),
  pickup_slots: z.array(z.string().trim().min(2).max(60)).min(1).max(16),
})

// Every endpoint inside /api/admin requires verified Supabase JWT + role === 'admin'
router.use(requireSupabase, requireAdmin)

router.get('/overview', async (_req, res) => {
  const supabase = getSupabaseAdmin()
  const [{ data: orders }, { data: files }] = await Promise.all([
    supabase
      .from('print_orders')
      .select('id, order_number, guest_name, order_status, total_amount, delivery_type, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('print_files')
      .select('id, expires_at, processed'),
  ])

  const list = orders || []
  const now = new Date()
  const todayStr = now.toISOString().slice(0, 10)
  const soonIso = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString()

  const totalOrders = list.length
  const newOrders = list.filter((o) => o.order_status === 'received').length
  const pendingOrders = list.filter((o) => ['received', 'reviewing'].includes(o.order_status)).length
  const printingOrders = list.filter((o) => o.order_status === 'printing').length
  const completedOrders = list.filter((o) => o.order_status === 'completed').length
  const cancelledOrders = list.filter((o) => o.order_status === 'cancelled').length
  const todayOrders = list.filter((o) => String(o.created_at || '').slice(0, 10) === todayStr).length
  const totalRevenue = list
    .filter((o) => o.order_status !== 'cancelled')
    .reduce((sum, o) => sum + Number(o.total_amount || 0), 0)

  const expiringFilesCount = (files || []).filter(
    (f) => f.expires_at && f.expires_at <= soonIso
  ).length

  return res.json({
    overview: {
      totalOrders,
      newOrders,
      pendingOrders,
      printingOrders,
      completedOrders,
      cancelledOrders,
      todayOrders,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      expiringFilesCount,
      recentActivity: list.slice(0, 8),
    },
  })
})

router.get('/orders', async (req, res) => {
  const supabase = getSupabaseAdmin()
  const sortOldest = req.query.sort === 'oldest'

  let query = supabase
    .from('print_orders')
    .select(
      '*, print_files(id, original_filename, file_type, file_size, page_count, processed, expires_at, ai_warnings), order_status_history(id, from_status, to_status, note, created_at)'
    )
    .order('created_at', { ascending: sortOldest })
    .limit(300)

  const statusFilter = String(req.query.status || '').trim()
  if (statusFilter && statusFilter !== 'all' && ALL_STATUSES.includes(statusFilter)) {
    query = query.eq('order_status', statusFilter)
  }

  const fulfillmentFilter = String(req.query.fulfillment || '').trim()
  if (['pickup', 'delivery'].includes(fulfillmentFilter)) {
    query = query.eq('delivery_type', fulfillmentFilter)
  }

  if (req.query.from) query = query.gte('created_at', String(req.query.from))
  if (req.query.to) query = query.lte('created_at', `${String(req.query.to)}T23:59:59.999Z`)

  const { data, error } = await query
  if (error) return res.status(500).json({ error: error.message })

  let results = data || []
  const q = String(req.query.q || '').trim().toLowerCase()
  if (q) {
    results = results.filter(
      (o) =>
        String(o.order_number || '').toLowerCase().includes(q) ||
        String(o.guest_name || '').toLowerCase().includes(q) ||
        String(o.guest_phone || '').toLowerCase().includes(q)
    )
  }

  return res.json({ orders: results })
})

router.patch('/orders/:id/status', async (req, res) => {
  const parsed = statusSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid order status.' })
  }

  const supabase = getSupabaseAdmin()
  const { data: order, error } = await supabase
    .from('print_orders')
    .select('id, order_number, order_status')
    .eq('id', req.params.id)
    .maybeSingle()

  if (error || !order) return res.status(404).json({ error: 'Order not found.' })

  if (!canTransitionStatus(order.order_status, parsed.data.status)) {
    return res.status(400).json({
      error: `Invalid transition from "${order.order_status}" to "${parsed.data.status}".`,
    })
  }

  const { data: updated, error: updErr } = await supabase
    .from('print_orders')
    .update({ order_status: parsed.data.status })
    .eq('id', order.id)
    .select('*')
    .single()

  if (updErr) return res.status(500).json({ error: updErr.message })

  // Start exact 30-minute handover OTP expiry window once ready for pickup / out for delivery
  if (['ready', 'out_for_delivery'].includes(parsed.data.status)) {
    await startReadyHandoverExpiry(supabase, order.id).catch(() => {})
  }

  await supabase.from('order_status_history').insert({
    order_id: order.id,
    from_status: order.order_status,
    to_status: parsed.data.status,
    changed_by: req.user.id,
    note: parsed.data.note || '',
  })

  await logAdminAction(supabase, req.user.id, 'update_order_status', 'order', order.order_number, {
    from: order.order_status,
    to: parsed.data.status,
  })

  return res.json({ order: updated })
})

// ---------- Document Management ----------
router.get('/documents', async (_req, res) => {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('print_files')
    .select(
      'id, order_id, original_filename, file_type, file_size, page_count, processed, processed_at, ai_warnings, created_at, expires_at, print_orders(order_number, copies, print_type, paper_size, print_sides, order_status)'
    )
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) return res.status(500).json({ error: error.message })
  return res.json({ documents: data || [] })
})

router.patch('/documents/:id/processed', async (req, res) => {
  const parsed = processedSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid processed flag.' })

  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('print_files')
    .update({
      processed: parsed.data.processed,
      processed_at: parsed.data.processed ? new Date().toISOString() : null,
    })
    .eq('id', req.params.id)
    .select('id, original_filename, processed, processed_at')
    .single()

  if (error) return res.status(400).json({ error: error.message })
  await logAdminAction(supabase, req.user.id, 'mark_document_processed', 'document', data.id, {
    processed: data.processed,
  })
  return res.json({ document: data })
})

router.delete('/documents/:id', async (req, res) => {
  const supabase = getSupabaseAdmin()
  const { data: fileRow } = await supabase
    .from('print_files')
    .select('id, original_filename, storage_path')
    .eq('id', req.params.id)
    .maybeSingle()

  if (!fileRow) return res.status(404).json({ error: 'Document not found.' })
  await supabase.storage.from(env.storageBucket).remove([fileRow.storage_path])
  await supabase.from('print_files').delete().eq('id', fileRow.id)
  await logAdminAction(supabase, req.user.id, 'delete_document', 'document', fileRow.id, {
    filename: fileRow.original_filename,
  })
  return res.json({ ok: true, deletedId: fileRow.id })
})

router.post('/documents/purge-expired', async (req, res) => {
  const result = await purgeExpiredDocuments()
  await logAdminAction(getSupabaseAdmin(), req.user.id, 'purge_expired_documents', 'document', 'batch', result)
  return res.json(result)
})

// ---------- Customer Management ----------
router.get('/customers', async (req, res) => {
  const supabase = getSupabaseAdmin()
  const [{ data: users, error }, { data: orders }, { data: addresses }] = await Promise.all([
    supabase
      .from('users')
      .select('id, full_name, email, phone, preferred_language, role, is_disabled, created_at')
      .order('created_at', { ascending: false }),
    supabase.from('print_orders').select('user_id, total_amount, order_status'),
    supabase.from('addresses').select('id, user_id'),
  ])

  if (error) return res.status(500).json({ error: error.message })

  const orderMap = new Map()
  for (const o of orders || []) {
    if (!o.user_id) continue
    const prev = orderMap.get(o.user_id) || { count: 0, spent: 0 }
    prev.count += 1
    if (o.order_status !== 'cancelled') prev.spent += Number(o.total_amount || 0)
    orderMap.set(o.user_id, prev)
  }

  const addrCount = new Map()
  for (const a of addresses || []) {
    addrCount.set(a.user_id, (addrCount.get(a.user_id) || 0) + 1)
  }

  const q = String(req.query.q || '').trim().toLowerCase()
  let list = (users || []).map((u) => {
    const stats = orderMap.get(u.id) || { count: 0, spent: 0 }
    return {
      ...u,
      orderCount: stats.count,
      totalSpent: Math.round(stats.spent * 100) / 100,
      addressCount: addrCount.get(u.id) || 0,
    }
  })

  if (q) {
    list = list.filter(
      (u) =>
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
    )
  }

  return res.json({ customers: list })
})

router.get('/customers/:id', async (req, res) => {
  const supabase = getSupabaseAdmin()
  const [{ data: user }, { data: orders }, { data: addresses }] = await Promise.all([
    supabase
      .from('users')
      .select('id, full_name, email, phone, preferred_language, role, is_disabled, created_at')
      .eq('id', req.params.id)
      .maybeSingle(),
    supabase
      .from('print_orders')
      .select('id, order_number, order_status, total_amount, total_pages, created_at')
      .eq('user_id', req.params.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('addresses')
      .select('*')
      .eq('user_id', req.params.id)
      .order('created_at', { ascending: false }),
  ])

  if (!user) return res.status(404).json({ error: 'Customer not found.' })
  return res.json({ customer: user, orders: orders || [], addresses: addresses || [] })
})

router.patch('/customers/:id/status', async (req, res) => {
  const parsed = customerStatusSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid status payload.' })

  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot disable your own administrator account.' })
  }

  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('users')
    .update({ is_disabled: parsed.data.isDisabled })
    .eq('id', req.params.id)
    .select('id, email, is_disabled')
    .single()

  if (error) return res.status(400).json({ error: error.message })
  await logAdminAction(supabase, req.user.id, 'toggle_customer_status', 'user', data.id, {
    isDisabled: data.is_disabled,
  })
  return res.json({ customer: data })
})

// ---------- Shop Location & Delivery Settings ----------
router.get('/shop', async (_req, res) => {
  const shop = await fetchShopSettings(getSupabaseAdmin())
  return res.json({ shop })
})

router.put('/shop', async (req, res) => {
  const parsed = shopSettingsSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid shop settings.', details: parsed.error.flatten() })
  }

  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('shop_settings')
    .upsert({ id: 1, ...parsed.data, updated_at: new Date().toISOString() }, { onConflict: 'id' })
    .select('*')
    .single()

  if (error) return res.status(500).json({ error: error.message })
  await logAdminAction(supabase, req.user.id, 'update_shop_settings', 'shop', '1', {
    shop_name: data.shop_name,
    delivery_enabled: data.delivery_enabled,
    retention_hours: data.retention_hours,
  })
  return res.json({ shop: data })
})

// ---------- Real Analytics ----------
router.get('/analytics', async (req, res) => {
  const days = Math.max(7, Math.min(90, Number(req.query.days) || 14))
  const cutoffIso = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10)
  const supabase = getSupabaseAdmin()

  const { data: orders, error } = await supabase
    .from('print_orders')
    .select('id, user_id, guest_phone, order_status, print_type, paper_size, binding, delivery_type, total_amount, total_pages, created_at')
    .gte('created_at', `${cutoffIso}T00:00:00.000Z`)

  if (error) return res.status(500).json({ error: error.message })

  const list = orders || []
  const byDayMap = new Map()
  for (let i = days - 1; i >= 0; i--) {
    const key = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10)
    byDayMap.set(key, { date: key, orders: 0, revenue: 0 })
  }

  const ordersByStatus = {}
  const printTypeDistribution = { bw: 0, color: 0 }
  const serviceCounts = new Map()
  const customerOrderCounts = new Map()

  let totalRevenue = 0
  let totalPages = 0

  for (const o of list) {
    const dayKey = String(o.created_at || '').slice(0, 10)
    if (byDayMap.has(dayKey)) {
      const entry = byDayMap.get(dayKey)
      entry.orders += 1
      if (o.order_status !== 'cancelled') entry.revenue += Number(o.total_amount || 0)
    }

    ordersByStatus[o.order_status] = (ordersByStatus[o.order_status] || 0) + 1
    if (o.order_status !== 'cancelled') {
      totalRevenue += Number(o.total_amount || 0)
      totalPages += Number(o.total_pages || 0)
      printTypeDistribution[o.print_type === 'color' ? 'color' : 'bw'] += 1
    }

    const svcKey = `${o.paper_size} ${o.print_type === 'color' ? 'Colour' : 'B&W'}`
    serviceCounts.set(svcKey, (serviceCounts.get(svcKey) || 0) + 1)
    if (o.binding && o.binding !== 'none') {
      serviceCounts.set(`Binding: ${o.binding}`, (serviceCounts.get(`Binding: ${o.binding}`) || 0) + 1)
    }

    const custKey = o.user_id || o.guest_phone || o.id
    customerOrderCounts.set(custKey, (customerOrderCounts.get(custKey) || 0) + 1)
  }

  let newCustomers = 0
  let returningCustomers = 0
  for (const count of customerOrderCounts.values()) {
    if (count > 1) returningCustomers += 1
    else newCustomers += 1
  }

  const topServices = Array.from(serviceCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)

  const ordersByDay = Array.from(byDayMap.values()).map((d) => ({
    ...d,
    revenue: Math.round(d.revenue * 100) / 100,
  }))

  return res.json({
    analytics: {
      days,
      totalOrders: list.length,
      activeQueue: list.filter((o) => !['completed', 'cancelled'].includes(o.order_status)).length,
      completed: list.filter((o) => o.order_status === 'completed').length,
      revenue: Math.round(totalRevenue * 100) / 100,
      totalPages,
      ordersByDay,
      revenueByDay: ordersByDay.map((d) => ({ date: d.date, revenue: d.revenue })),
      ordersByStatus,
      printTypeDistribution,
      topServices,
      newVsReturning: { newCustomers, returningCustomers },
    },
  })
})

router.get('/audit-logs', async (_req, res) => {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('admin_audit_logs')
    .select('id, admin_id, action, target_type, target_id, metadata, created_at')
    .order('created_at', { ascending: false })
    .limit(60)

  if (error) return res.status(500).json({ error: error.message })
  return res.json({ logs: data || [] })
})

// ---------- Payment Management ----------
const refundSchema = z.object({
  refundReference: z.string().trim().max(120).optional().default(''),
  note: z.string().trim().max(240).optional().default(''),
})

router.get('/payments', async (req, res) => {
  const supabase = getSupabaseAdmin()
  let query = supabase
    .from('payments')
    .select(
      'id, order_id, amount, currency, gateway, payment_method, payment_status, payment_reference, razorpay_order_id, razorpay_payment_id, refund_reference, failure_reason, verified_at, created_at, print_orders(order_number, guest_name, guest_phone, order_status)'
    )
    .order('created_at', { ascending: false })
    .limit(250)

  const statusFilter = String(req.query.status || '').trim()
  if (['pending', 'paid', 'failed', 'refunded'].includes(statusFilter)) {
    query = query.eq('payment_status', statusFilter)
  }

  const { data, error } = await query
  if (error) return res.status(500).json({ error: error.message })

  let list = data || []
  const q = String(req.query.q || '').trim().toLowerCase()
  if (q) {
    list = list.filter(
      (p) =>
        String(p.print_orders?.order_number || '').toLowerCase().includes(q) ||
        String(p.razorpay_payment_id || '').toLowerCase().includes(q) ||
        String(p.payment_reference || '').toLowerCase().includes(q)
    )
  }

  return res.json({ payments: list })
})

// Records a refund on an already-paid transaction (NEVER allows marking unverified gateway payments as paid)
router.post('/payments/:id/refund', async (req, res) => {
  const parsed = refundSchema.safeParse(req.body || {})
  if (!parsed.success) return res.status(400).json({ error: 'Invalid refund payload.' })

  const supabase = getSupabaseAdmin()
  const { data: payRow } = await supabase
    .from('payments')
    .select('id, order_id, payment_status, amount')
    .eq('id', req.params.id)
    .maybeSingle()

  if (!payRow) return res.status(404).json({ error: 'Payment record not found.' })
  if (payRow.payment_status !== 'paid') {
    return res.status(400).json({ error: 'Only paid transactions can be marked refunded.' })
  }

  const { data: updated, error } = await supabase
    .from('payments')
    .update({
      payment_status: 'refunded',
      refund_reference: parsed.data.refundReference || `REF-${Date.now()}`,
    })
    .eq('id', payRow.id)
    .select('*')
    .single()

  if (error) return res.status(500).json({ error: error.message })
  await supabase.from('print_orders').update({ payment_status: 'refunded' }).eq('id', payRow.order_id)
  await logAdminAction(supabase, req.user.id, 'record_refund', 'payment', payRow.id, {
    amount: payRow.amount,
    refundReference: updated.refund_reference,
    note: parsed.data.note,
  })

  return res.json({ payment: updated })
})

router.get('/payments/export', async (_req, res) => {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('payments')
    .select(
      'created_at, amount, currency, gateway, payment_method, payment_status, payment_reference, razorpay_payment_id, refund_reference, print_orders(order_number)'
    )
    .order('created_at', { ascending: false })
    .limit(1000)

  if (error) return res.status(500).json({ error: error.message })

  const header = 'Order Number,Date,Amount,Currency,Gateway,Method,Status,Reference,Refund Ref'
  const lines = (data || []).map((r) =>
    [
      r.print_orders?.order_number || '',
      r.created_at || '',
      r.amount || 0,
      r.currency || 'INR',
      r.gateway || '',
      r.payment_method || '',
      r.payment_status || '',
      r.razorpay_payment_id || r.payment_reference || '',
      r.refund_reference || '',
    ]
      .map((val) => {
        const s = String(val)
        const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
        return `"${safe.replace(/"/g, '""')}"`
      })
      .join(',')
  )

  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="fastprintout-transactions.csv"')
  return res.send([header, ...lines].join('\n'))
})

export default router
