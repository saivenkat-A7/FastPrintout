import assert from 'node:assert/strict'
import test from 'node:test'
import { detectTrueMimeType, estimatePdfPageCount } from '../src/middleware/upload.js'
import { canTransitionStatus, generateOrderNumber, sanitizeFilename } from '../src/utils/orderState.js'
import { calculateOrderTotals, FALLBACK_PRICING_CONFIG } from '../src/utils/pricing.js'

test('detectTrueMimeType validates PDF, PNG, JPEG magic bytes and rejects spoofs', () => {
  const pdf = Buffer.from('%PDF-1.7\n1 0 obj', 'latin1')
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46])
  const spoof = Buffer.from('<html>not a pdf</html>', 'utf8')

  assert.equal(detectTrueMimeType(pdf), 'application/pdf')
  assert.equal(detectTrueMimeType(png), 'image/png')
  assert.equal(detectTrueMimeType(jpg), 'image/jpeg')
  assert.equal(detectTrueMimeType(spoof), null)
})

test('estimatePdfPageCount counts /Type /Page objects without matching /Pages', () => {
  const fakePdf = Buffer.from(
    '%PDF-1.4 /Type /Pages /Count 3 /Type /Page /Type /Page /Type /Page',
    'latin1'
  )
  assert.equal(estimatePdfPageCount(fakePdf, 1), 3)
})

test('canTransitionStatus enforces valid order workflow transitions', () => {
  assert.equal(canTransitionStatus('received', 'printing'), true)
  assert.equal(canTransitionStatus('received', 'cancelled'), true)
  assert.equal(canTransitionStatus('printing', 'ready'), true)
  assert.equal(canTransitionStatus('completed', 'printing'), false)
  assert.equal(canTransitionStatus('cancelled', 'ready'), false)
})

test('generateOrderNumber and sanitizeFilename produce safe identifiers', () => {
  const num = generateOrderNumber()
  assert.match(num, /^QP-\d{4}[0-9A-F]{2}$/)
  assert.equal(sanitizeFilename('../../evil file (1).pdf'), 'evil_file_1_.pdf')
})

test('calculateOrderTotals computes authoritative totals ignoring untrusted client inputs', () => {
  const res = calculateOrderTotals(
    [
      {
        name: 'notes.pdf',
        pageCount: 10,
        copies: 2,
        paperSize: 'A4',
        printType: 'bw',
        printSides: 'double',
        binding: 'spiral',
        // untrusted fake field should be ignored
        totalAmount: 0.01,
      },
    ],
    'delivery',
    'near',
    FALLBACK_PRICING_CONFIG
  )

  assert.equal(res.printingCost, 30)
  assert.equal(res.duplexSavings, 10)
  assert.equal(res.bindingCost, 70)
  assert.equal(res.deliveryFee, 25)
  assert.equal(res.totalAmount, 125)
})
