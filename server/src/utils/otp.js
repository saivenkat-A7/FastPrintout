import crypto from 'node:crypto'
import { env } from '../config/env.js'

export const MAX_OTP_ATTEMPTS = 5
export const OTP_BLOCK_MINUTES = 15
export const OTP_READY_EXPIRY_MINUTES = 30
const INITIAL_PRE_READY_HOURS = 24

function deriveEncryptionKey(secretOverride) {
  const material =
    secretOverride ||
    process.env.OTP_ENCRYPTION_SECRET ||
    env.supabaseServiceRoleKey ||
    env.razorpayKeySecret ||
    ''
  if (!material) return null
  return crypto.createHash('sha256').update(`fastprintout-otp-v1:${material}`).digest()
}

/**
 * Generates a cryptographically secure 6-digit numeric OTP (000000 - 999999).
 */
export function generateSecureOtp() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
}

/**
 * Computes a salted scrypt hash so plaintext OTPs are never stored in PostgreSQL.
 */
export function hashOtp(otp) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(String(otp), salt, 32).toString('hex')
  return `${salt}:${derived}`
}

/**
 * Constant-time verification against a stored `salt:hash` string.
 */
export function verifyOtpHash(otp, storedHash) {
  if (!otp || !storedHash || !/^\d{6}$/.test(String(otp))) return false
  const parts = String(storedHash).split(':')
  if (parts.length !== 2) return false
  const [salt, expectedHex] = parts
  const actualBuf = crypto.scryptSync(String(otp), salt, 32)
  const expectedBuf = Buffer.from(expectedHex, 'hex')
  if (actualBuf.length !== expectedBuf.length) return false
  return crypto.timingSafeEqual(actualBuf, expectedBuf)
}

/**
 * Encrypts the OTP using AES-256-GCM solely so the authenticated order owner can
 * securely retrieve it before handover. Wiped to NULL immediately once consumed.
 */
export function encryptOtpForOwner(otp, secretOverride) {
  const key = deriveEncryptionKey(secretOverride)
  if (!key) return null
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([cipher.update(String(otp), 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`
}

export function decryptOtpForOwner(ciphertext, secretOverride) {
  if (!ciphertext) return null
  const key = deriveEncryptionKey(secretOverride)
  if (!key) return null
  try {
    const parts = String(ciphertext).split(':')
    if (parts.length !== 3) return null
    const [ivHex, tagHex, dataHex] = parts
    const hexOk = (h) => h.length > 0 && h.length % 2 === 0 && /^[0-9a-f]+$/i.test(h)
    if (!hexOk(ivHex) || !hexOk(tagHex) || !hexOk(dataHex)) return null
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'))
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
    const dec = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ])
    return dec.toString('utf8')
  } catch {
    return null
  }
}

/**
 * Issues a fresh FP Order ID (using atomic DB sequence if needed) + hashed OTP.
 * Never returns or logs otpHash/otpCiphertext outside DB persistence.
 */
export async function issueOrderOtp(supabase, order, { forceRegenerate = false, readyNow = false } = {}) {
  // Reuse existing active OTP unless explicitly regenerated
  if (!forceRegenerate && order.otp_hash && !order.otp_consumed_at) {
    return {
      orderNumber: order.order_number,
      otp: decryptOtpForOwner(order.otp_ciphertext),
      expiresAt: order.otp_expires_at,
      reused: true,
    }
  }

  let orderNumber = order.order_number
  // Upgrade to canonical FPYYYYMMDDXXXX format when missing or non-FP
  if (!/^FP\d{12}$/.test(String(orderNumber || ''))) {
    const { data: generated } = await supabase.rpc('generate_fp_order_number')
    if (generated) {
      orderNumber = String(generated)
    } else {
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '')
      orderNumber = `FP${today}${String(crypto.randomInt(1000, 9999))}`
    }
  }

  const otp = generateSecureOtp()
  const otpHash = hashOtp(otp)
  const otpCiphertext = encryptOtpForOwner(otp)
  const expiresAt = readyNow
    ? new Date(Date.now() + OTP_READY_EXPIRY_MINUTES * 60 * 1000).toISOString()
    : new Date(Date.now() + INITIAL_PRE_READY_HOURS * 60 * 60 * 1000).toISOString()

  const { error } = await supabase
    .from('print_orders')
    .update({
      order_number: orderNumber,
      otp_hash: otpHash,
      otp_ciphertext: otpCiphertext,
      otp_expires_at: expiresAt,
      otp_verified_at: null,
      otp_consumed_at: null,
      verification_attempts: 0,
      verification_blocked_until: null,
      handover_type: order.delivery_type === 'delivery' ? 'delivery' : 'pickup',
      handover_status: 'awaiting_customer',
    })
    .eq('id', order.id)

  if (error) {
    throw new Error(`Could not issue handover OTP: ${error.message}`)
  }

  // Record history WITHOUT storing any OTP value
  await supabase.from('order_handover_history').insert({
    order_id: order.id,
    order_number: orderNumber,
    staff_id: null,
    handover_type: order.delivery_type === 'delivery' ? 'delivery' : 'pickup',
    event_type: forceRegenerate ? 'otp_regenerated' : 'otp_issued',
    result: forceRegenerate ? 'regenerated' : 'issued',
    note: readyNow ? 'Expires in 30 minutes' : 'Expires 30 minutes after order is ready',
  })

  return { orderNumber, otp, expiresAt, reused: false }
}

/**
 * Starts the 30-minute expiry window once an order becomes ready for pickup or out for delivery.
 */
export async function startReadyHandoverExpiry(supabase, orderId) {
  const expiresAt = new Date(Date.now() + OTP_READY_EXPIRY_MINUTES * 60 * 1000).toISOString()
  await supabase
    .from('print_orders')
    .update({ otp_expires_at: expiresAt })
    .eq('id', orderId)
    .is('otp_consumed_at', null)
  return expiresAt
}

export function isOrderReadyForHandover(order) {
  if (!order) return false
  if (order.delivery_type === 'delivery') {
    return order.order_status === 'out_for_delivery' || order.order_status === 'ready'
  }
  return order.order_status === 'ready'
}
