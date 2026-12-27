import { generateOrderId } from '../utils/format'
import { DEFAULT_PRICING_CONFIG, normalizePricingConfig } from '../utils/pricing'

const ORDERS_KEY = 'quickprint_orders_v1'
const USER_KEY = 'quickprint_user_v1'
const SESSION_KEY = 'quickprint_session_v1'
const ADMIN_KEY = 'quickprint_admin_v1'
const PRICING_KEY = 'quickprint_pricing_config_v1'
const ADDRESSES_KEY = 'quickprint_addresses_v1'

export const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

function apiUrl(path) {
  return `${API_BASE_URL}${path}`
}

export function getStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveStoredSession(session) {
  try {
    if (session?.access_token) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    // ignore
  }
}

async function apiRequest(path, options = {}) {
  const session = getStoredSession()
  const headers = { ...(options.headers || {}) }
  if (session?.access_token && !headers.Authorization) {
    headers.Authorization = `Bearer ${session.access_token}`
  }
  if (!(options.body instanceof FormData) && options.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  const res = await fetch(apiUrl(path), {
    ...options,
    headers,
    body:
      options.body instanceof FormData
        ? options.body
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`)
    err.status = res.status
    err.code = data.code
    throw err
  }
  return data
}

/**
 * Normalizes a Supabase `print_orders` row into the UI shape used across Track, Account & Admin.
 */
export function normalizeDbOrder(row) {
  if (!row) return null
  if (row.pricing && row.fileName) return row // already normalized preview record

  const items = Array.isArray(row.items_breakdown) ? row.items_breakdown : []
  const firstFile = Array.isArray(row.print_files) && row.print_files[0] ? row.print_files[0] : null
  const primaryName =
    items.length > 1
      ? `${items[0]?.name || firstFile?.original_filename || 'Document'} (+${items.length - 1} more)`
      : items[0]?.name || firstFile?.original_filename || 'Document'

  return {
    id: row.order_number || row.id,
    dbId: row.id,
    customerName: row.guest_name || '',
    customerPhone: row.guest_phone || '',
    customerEmail: row.guest_email || '',
    fileName: primaryName,
    fileType: firstFile?.file_type || 'application/pdf',
    fileSize: firstFile?.file_size || 0,
    files: row.print_files || [],
    totalPages: Number(row.total_pages || 1),
    selectedPages: Array.isArray(row.selected_pages)
      ? row.selected_pages
      : Array.from({ length: Number(row.total_pages || 1) }, (_, i) => i + 1),
    colorMode: row.print_type || 'bw',
    paperSize: row.paper_size || 'A4',
    printSide: row.print_sides || 'single',
    orientation: row.orientation || 'portrait',
    copies: Number(row.copies || 1),
    binding: row.binding || 'none',
    fulfillment: row.delivery_type || 'pickup',
    deliveryZone: row.delivery_zone || 'near',
    address: row.delivery_address || '',
    pickupSlot: row.pickup_slot || '',
    notes: row.notes || '',
    status: row.order_status || 'received',
    paymentStatus: row.payment_status || 'pending',
    handoverStatus: row.handover_status || 'awaiting_customer',
    handoverType: row.handover_type || row.delivery_type || 'pickup',
    otpVerifiedAt: row.otp_verified_at || null,
    otpExpiresAt: row.otp_expires_at || null,
    pricing: {
      printingCost: Number(row.printing_cost || 0),
      duplexSavings: Number(row.duplex_savings || 0),
      bindingCost: Number(row.binding_cost || 0),
      deliveryFee: Number(row.delivery_fee || 0),
      total: Number(row.total_amount || 0),
      totalSheets: items.reduce((s, i) => s + Number(i.totalSheets || 0), 0) || Number(row.total_pages || 1),
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// ---------- Live API Functions ----------

export async function checkBackendHealth() {
  try {
    const data = await apiRequest('/api/health')
    return { reachable: true, supabaseConfigured: Boolean(data.supabaseConfigured) }
  } catch {
    return { reachable: false, supabaseConfigured: false }
  }
}

export const authApi = {
  register: (payload) => apiRequest('/api/auth/register', { method: 'POST', body: payload }),
  login: (payload) => apiRequest('/api/auth/login', { method: 'POST', body: payload }),
  logout: () => apiRequest('/api/auth/logout', { method: 'POST' }),
  forgotPassword: (email) =>
    apiRequest('/api/auth/forgot-password', { method: 'POST', body: { email } }),
  me: () => apiRequest('/api/auth/me'),
  updateProfile: (payload) => apiRequest('/api/auth/me', { method: 'PUT', body: payload }),
}

export const documentsApi = {
  async upload(file, pageCount = 1) {
    const form = new FormData()
    form.append('file', file)
    form.append('pageCount', String(pageCount))
    return apiRequest('/api/documents/upload', { method: 'POST', body: form })
  },
  getSignedUrl: (id) => apiRequest(`/api/documents/${encodeURIComponent(id)}`),
  remove: (id) => apiRequest(`/api/documents/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}

export const ordersApi = {
  create: (payload, idempotencyKey) =>
    apiRequest('/api/orders', {
      method: 'POST',
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
      body: { ...payload, idempotencyKey },
    }),
  listMine: () => apiRequest('/api/orders'),
  getById: (id) => apiRequest(`/api/orders/${encodeURIComponent(id)}`),
  cancel: (dbId) => apiRequest(`/api/orders/${encodeURIComponent(dbId)}/cancel`, { method: 'PATCH' }),
}

export const pricingApi = {
  get: () => apiRequest('/api/pricing'),
  calculate: (params) => apiRequest(`/api/pricing/calculate?${new URLSearchParams(params)}`),
  update: (payload) => apiRequest('/api/pricing', { method: 'PUT', body: payload }),
}

export const addressesApi = {
  list: () => apiRequest('/api/addresses'),
  create: (payload) => apiRequest('/api/addresses', { method: 'POST', body: payload }),
  update: (id, payload) =>
    apiRequest(`/api/addresses/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  remove: (id) => apiRequest(`/api/addresses/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}

export const adminApi = {
  overview: () => apiRequest('/api/admin/overview'),
  listOrders: (params = {}) => {
    const query = typeof params === 'string' ? `status=${encodeURIComponent(params)}` : new URLSearchParams(params).toString()
    return apiRequest(`/api/admin/orders?${query}`)
  },
  updateOrderStatus: (dbId, status, note = '') =>
    apiRequest(`/api/admin/orders/${encodeURIComponent(dbId)}/status`, {
      method: 'PATCH',
      body: { status, note },
    }),
  listDocuments: () => apiRequest('/api/admin/documents'),
  markDocumentProcessed: (id, processed) =>
    apiRequest(`/api/admin/documents/${encodeURIComponent(id)}/processed`, {
      method: 'PATCH',
      body: { processed },
    }),
  deleteDocument: (id) =>
    apiRequest(`/api/admin/documents/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  purgeExpiredDocuments: () =>
    apiRequest('/api/admin/documents/purge-expired', { method: 'POST' }),
  listCustomers: (q = '') =>
    apiRequest(`/api/admin/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  getCustomer: (id) => apiRequest(`/api/admin/customers/${encodeURIComponent(id)}`),
  toggleCustomerStatus: (id, isDisabled) =>
    apiRequest(`/api/admin/customers/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { isDisabled },
    }),
  getShop: () => apiRequest('/api/admin/shop'),
  updateShop: (payload) => apiRequest('/api/admin/shop', { method: 'PUT', body: payload }),
  analytics: (days = 14) => apiRequest(`/api/admin/analytics?days=${encodeURIComponent(days)}`),
  auditLogs: () => apiRequest('/api/admin/audit-logs'),
  listPayments: (params = {}) =>
    apiRequest(`/api/admin/payments?${new URLSearchParams(params).toString()}`),
  recordRefund: (paymentId, payload = {}) =>
    apiRequest(`/api/admin/payments/${encodeURIComponent(paymentId)}/refund`, {
      method: 'POST',
      body: payload,
    }),
}

export const paymentsApi = {
  getConfig: () => apiRequest('/api/payments/config'),
  createOrder: (orderId, idempotencyKey) =>
    apiRequest('/api/payments/create-order', {
      method: 'POST',
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
      body: { orderId, idempotencyKey },
    }),
  verify: (payload) => apiRequest('/api/payments/verify', { method: 'POST', body: payload }),
  markOffline: (orderId, method) =>
    apiRequest('/api/payments/mark-offline', { method: 'POST', body: { orderId, method } }),
  recordFailure: (payload) =>
    apiRequest('/api/payments/record-failure', { method: 'POST', body: payload }),
  getForOrder: (orderId) => apiRequest(`/api/payments/order/${encodeURIComponent(orderId)}`),
}

export const aiApi = {
  status: () => apiRequest('/api/ai/status'),
  chat: (payload) => apiRequest('/api/ai/chat', { method: 'POST', body: payload }),
  analyze: (payload) => apiRequest('/api/ai/analyze', { method: 'POST', body: payload }),
}

export const shopApi = {
  get: () => apiRequest('/api/shop'),
}

export const handoverApi = {
  getMyOtp: (orderId) => apiRequest(`/api/handover/my-otp/${encodeURIComponent(orderId)}`),
  getAssigned: () => apiRequest('/api/handover/assigned'),
  lookup: (orderNumber) => apiRequest(`/api/handover/lookup/${encodeURIComponent(orderNumber)}`),
  verify: (orderId, otp) =>
    apiRequest('/api/handover/verify', { method: 'POST', body: { orderId, otp } }),
  regenerate: (orderId) =>
    apiRequest('/api/handover/regenerate', { method: 'POST', body: { orderId } }),
  assignStaff: (orderId, staffId) =>
    apiRequest(`/api/handover/assign/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      body: { staffId },
    }),
}

// ---------- Local Preview Fallback Storage (used when Supabase isn't configured yet) ----------

const SEED_ORDERS = [
  {
    id: 'QP-1042',
    customerName: 'Ananya Reddy',
    customerPhone: '+91 98480 22311',
    customerEmail: 'ananya@example.com',
    fileName: 'DBMS_Unit1_Notes.pdf',
    fileType: 'application/pdf',
    fileSize: 1843200,
    totalPages: 24,
    selectedPages: Array.from({ length: 24 }, (_, i) => i + 1),
    colorMode: 'bw',
    paperSize: 'A4',
    printSide: 'double',
    orientation: 'portrait',
    copies: 2,
    binding: 'spiral',
    fulfillment: 'pickup',
    deliveryZone: 'near',
    address: '',
    notes: 'Include thin blue transparent cover sheet.',
    status: 'printing',
    pricing: {
      printingCost: 72,
      duplexSavings: 24,
      bindingCost: 70,
      deliveryFee: 0,
      total: 142,
      totalSheets: 24,
    },
    createdAt: new Date(Date.now() - 35 * 60 * 1000).toISOString(),
  },
  {
    id: 'QP-1041',
    customerName: 'Kiran Kumar',
    customerPhone: '+91 90001 44589',
    customerEmail: 'kiran@example.com',
    fileName: 'Project_Poster_Final.png',
    fileType: 'image/png',
    fileSize: 3250112,
    totalPages: 1,
    selectedPages: [1],
    colorMode: 'color',
    paperSize: 'A3',
    printSide: 'single',
    orientation: 'landscape',
    copies: 3,
    binding: 'none',
    fulfillment: 'delivery',
    deliveryZone: 'near',
    address: 'Room 204, Sri Sai Hostel, Near Bus Stand',
    notes: 'Please keep flat inside envelope.',
    status: 'out_for_delivery',
    pricing: {
      printingCost: 60,
      duplexSavings: 0,
      bindingCost: 0,
      deliveryFee: 25,
      total: 85,
      totalSheets: 3,
    },
    createdAt: new Date(Date.now() - 120 * 60 * 1000).toISOString(),
  },
  {
    id: 'QP-1039',
    customerName: 'Priya Sharma',
    customerPhone: '+91 99890 11203',
    customerEmail: 'priya@example.com',
    fileName: 'Resume_2026_Updated.pdf',
    fileType: 'application/pdf',
    fileSize: 412000,
    totalPages: 2,
    selectedPages: [1, 2],
    colorMode: 'color',
    paperSize: 'A4',
    printSide: 'single',
    orientation: 'portrait',
    copies: 5,
    binding: 'none',
    fulfillment: 'pickup',
    deliveryZone: 'near',
    address: '',
    notes: 'Print on crisp bright white paper.',
    status: 'completed',
    pricing: {
      printingCost: 100,
      duplexSavings: 0,
      bindingCost: 0,
      deliveryFee: 0,
      total: 100,
      totalSheets: 10,
    },
    createdAt: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
  },
]

export function loadOrders() {
  try {
    const raw = localStorage.getItem(ORDERS_KEY)
    if (!raw) {
      localStorage.setItem(ORDERS_KEY, JSON.stringify(SEED_ORDERS))
      return SEED_ORDERS
    }
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_ORDERS
  } catch {
    return SEED_ORDERS
  }
}

export function saveOrders(orders) {
  try {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders))
  } catch {
    // ignore
  }
}

export function createOrderRecord(payload) {
  const existing = loadOrders()
  const id = generateOrderId()
  const record = {
    ...payload,
    id,
    status: 'received',
    createdAt: new Date().toISOString(),
  }
  const next = [record, ...existing]
  saveOrders(next)
  return record
}

export function updateOrderStatusRecord(orderId, newStatus) {
  const existing = loadOrders()
  const next = existing.map((order) =>
    order.id === orderId ? { ...order, status: newStatus, updatedAt: new Date().toISOString() } : order
  )
  saveOrders(next)
  return next
}

export function loadPricingConfig() {
  try {
    const raw = localStorage.getItem(PRICING_KEY)
    if (!raw) return DEFAULT_PRICING_CONFIG
    return normalizePricingConfig(JSON.parse(raw))
  } catch {
    return DEFAULT_PRICING_CONFIG
  }
}

export function savePricingConfig(config) {
  const normalized = normalizePricingConfig({
    ...config,
    isSampleRates: false,
    updatedAt: new Date().toISOString(),
  })
  try {
    localStorage.setItem(PRICING_KEY, JSON.stringify(normalized))
  } catch {
    // ignore
  }
  return normalized
}

export function clearPricingConfig() {
  try {
    localStorage.removeItem(PRICING_KEY)
  } catch {
    // ignore
  }
  return DEFAULT_PRICING_CONFIG
}

export function loadAddressesLocal() {
  try {
    const raw = localStorage.getItem(ADDRESSES_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function saveAddressesLocal(list) {
  try {
    localStorage.setItem(ADDRESSES_KEY, JSON.stringify(list))
  } catch {
    // ignore
  }
}

export function loadUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveUser(user) {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
    else localStorage.removeItem(USER_KEY)
  } catch {
    // ignore
  }
}

export function loadAdminSession() {
  try {
    return localStorage.getItem(ADMIN_KEY) === 'true'
  } catch {
    return false
  }
}

export function saveAdminSession(isAuthed) {
  try {
    if (isAuthed) localStorage.setItem(ADMIN_KEY, 'true')
    else localStorage.removeItem(ADMIN_KEY)
  } catch {
    // ignore
  }
}
