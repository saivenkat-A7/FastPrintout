import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'
import { app } from '../src/index.js'

test('GET /api/health returns service status and helmet security headers', async () => {
  const res = await request(app).get('/api/health')
  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.service, 'FastPrintout API')
  assert.ok(res.headers['x-content-type-options'] === 'nosniff')
  assert.equal(res.headers['x-powered-by'], undefined)
})

test('GET /api/ready reports configuration readiness without exposing secrets', async () => {
  const res = await request(app).get('/api/ready')
  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal('supabaseServiceRoleKey' in res.body, false)
  assert.equal('geminiApiKey' in res.body, false)
  assert.equal('razorpayKeySecret' in res.body, false)
})

test('GET /api/pricing and /api/pricing/calculate compute server-authoritative totals', async () => {
  const pr = await request(app).get('/api/pricing')
  assert.equal(pr.status, 200)
  assert.ok(pr.body.pricing?.paperRates?.A4)

  const calc = await request(app).get(
    '/api/pricing/calculate?pageCount=8&copies=2&printType=bw&paperSize=A4&printSides=double&binding=staple&deliveryType=delivery&deliveryZone=mid'
  )
  assert.equal(calc.status, 200)
  // 8 * 2 * 1.5 = 24 printing + 5*2 = 10 binding + 40 delivery = 74
  assert.equal(calc.body.breakdown.totalAmount, 74)
  assert.equal(calc.body.breakdown.duplexSavings, 8)
})

test('GET /api/shop returns pickup address, coordinates, and collection slots', async () => {
  const res = await request(app).get('/api/shop')
  assert.equal(res.status, 200)
  assert.ok(res.body.shop.shop_name)
  assert.ok(Array.isArray(res.body.shop.pickup_slots))
  assert.ok(res.body.shop.pickup_slots.length > 0)
})

test('AI endpoints enforce consent and provide Gemini or EN/TE FAQ fallback', async () => {
  const st = await request(app).get('/api/ai/status')
  assert.equal(st.status, 200)
  assert.ok(['gemini', 'faq_fallback'].includes(st.body.mode))

  const en = await request(app)
    .post('/api/ai/chat')
    .send({ message: 'What are your B&W and colour rates?', lang: 'en' })
  assert.equal(en.status, 200)
  assert.ok(en.body.reply.length > 10)

  const te = await request(app)
    .post('/api/ai/chat')
    .send({ message: 'ధరలు ఎంత?', lang: 'te' })
  assert.equal(te.status, 200)
  assert.ok(te.body.reply.length > 5)

  const noConsent = await request(app)
    .post('/api/ai/analyze')
    .send({ extractedText: 'Sample text over twenty chars long for testing.', consent: false })
  assert.equal(noConsent.status, 400)
})

test('Payment config never leaks secrets and unsigned webhooks are rejected', async () => {
  const cfg = await request(app).get('/api/payments/config')
  assert.equal(cfg.status, 200)
  assert.equal(cfg.body.mode, 'test')
  assert.equal('keySecret' in cfg.body, false)

  const create = await request(app).post('/api/payments/create-order').send({ orderId: 'FP202612270001' })
  assert.ok([401, 403, 404, 503].includes(create.status))

  const hook = await request(app)
    .post('/api/payments/webhook')
    .send({ event: 'payment.captured' })
  assert.ok([401, 503].includes(hook.status))
})

test('Protected admin, handover and database endpoints fail closed without leaking data', async () => {
  for (const path of [
    '/api/admin/overview',
    '/api/admin/orders',
    '/api/admin/documents',
    '/api/admin/customers',
    '/api/admin/payments',
    '/api/admin/analytics',
    '/api/admin/audit-logs',
    '/api/handover/my-otp/FP202612270001',
    '/api/handover/assigned',
    '/api/handover/lookup/FP202612270001',
  ]) {
    const res = await request(app).get(path)
    assert.ok([401, 403, 503].includes(res.status), `Expected 401/403/503 for ${path}, got ${res.status}`)
  }

  const verifyRes = await request(app)
    .post('/api/handover/verify')
    .send({ orderId: 'FP202612270001', otp: '482913' })
  assert.ok([401, 403, 503].includes(verifyRes.status))
})

test('Malformed JSON returns 400 and unknown routes return 404 without stack traces', async () => {
  const bad = await request(app)
    .post('/api/ai/chat')
    .set('Content-Type', 'application/json')
    .send('{bad-json')
  assert.equal(bad.status, 400)
  assert.equal('stack' in bad.body, false)

  const miss = await request(app).get('/api/does-not-exist')
  assert.equal(miss.status, 404)
  assert.equal('stack' in miss.body, false)
})

test('CORS rejects untrusted origins cleanly', async () => {
  const res = await request(app)
    .get('/api/health')
    .set('Origin', 'https://evil-attacker.example.com')
  assert.equal(res.status, 403)
})
