import crypto from 'node:crypto'
import { env, isRazorpayConfigured } from '../config/env.js'

/**
 * Constant-time HMAC-SHA256 verification for Razorpay checkout signatures.
 */
export function verifyRazorpayPaymentSignature({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  secret = env.razorpayKeySecret,
}) {
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !secret) {
    return false
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex')

  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(String(razorpaySignature), 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

/**
 * Constant-time HMAC-SHA256 verification for Razorpay webhook payloads.
 */
export function verifyRazorpayWebhookSignature({
  rawBody,
  signature,
  secret = env.razorpayWebhookSecret,
}) {
  if (!rawBody || !signature || !secret) return false
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex')

  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(String(signature), 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

/**
 * Creates a Razorpay order via REST API using Basic Auth (backend only).
 */
export async function createRazorpayOrder({ amountPaise, receipt, notes = {} }) {
  if (!isRazorpayConfigured()) {
    throw new Error('Razorpay test gateway is not configured on the server.')
  }

  const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64')
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: Math.round(amountPaise),
      currency: 'INR',
      receipt: String(receipt || '').slice(0, 40),
      notes,
    }),
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data?.id) {
    throw new Error(data?.error?.description || 'Could not create Razorpay payment order.')
  }
  return data
}
