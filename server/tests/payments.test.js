import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import test from 'node:test'
import {
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../src/utils/razorpay.js'

const TEST_SECRET = 'test_secret_123456'

test('verifyRazorpayPaymentSignature accepts valid HMAC-SHA256 signature and rejects invalid ones', () => {
  const orderId = 'order_Test001'
  const paymentId = 'pay_Test999'
  const validSig = crypto
    .createHmac('sha256', TEST_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex')

  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      secret: TEST_SECRET,
    }),
    true
  )

  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: 'pay_Tampered',
      razorpaySignature: validSig,
      secret: TEST_SECRET,
    }),
    false
  )

  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: '0'.repeat(validSig.length),
      secret: TEST_SECRET,
    }),
    false
  )
})

test('verifyRazorpayWebhookSignature verifies raw payload integrity', () => {
  const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', amount: 10000 }))
  const validSig = crypto.createHmac('sha256', TEST_SECRET).update(rawBody).digest('hex')
  const tamperedBody = Buffer.from(JSON.stringify({ event: 'payment.captured', amount: 100 }))

  assert.equal(
    verifyRazorpayWebhookSignature({ rawBody, signature: validSig, secret: TEST_SECRET }),
    true
  )
  assert.equal(
    verifyRazorpayWebhookSignature({ rawBody: tamperedBody, signature: validSig, secret: TEST_SECRET }),
    false
  )
})
