import assert from 'node:assert/strict'
import test from 'node:test'
import {
  decryptOtpForOwner,
  encryptOtpForOwner,
  generateSecureOtp,
  hashOtp,
  isOrderReadyForHandover,
  verifyOtpHash,
} from '../src/utils/otp.js'

const TEST_KEY = 'unit_test_secret_key_for_aes_gcm'

test('generateSecureOtp always yields 6 numeric digits', () => {
  for (let i = 0; i < 25; i++) {
    const otp = generateSecureOtp()
    assert.match(otp, /^\d{6}$/)
  }
})

test('hashOtp and verifyOtpHash use salted scrypt and reject wrong/malformed OTPs', () => {
  const otp = '482913'
  const hashA = hashOtp(otp)
  const hashB = hashOtp(otp)
  assert.notEqual(hashA, hashB, 'Same OTP must produce distinct salted hashes')
  assert.doesNotMatch(hashA, /482913/, 'Hash must never contain plaintext OTP')

  assert.equal(verifyOtpHash('482913', hashA), true)
  assert.equal(verifyOtpHash('482912', hashA), false)
  assert.equal(verifyOtpHash('abcdef', hashA), false)
  assert.equal(verifyOtpHash('4829', hashA), false)
})

test('encryptOtpForOwner and decryptOtpForOwner round-trip securely and reject tampering', () => {
  const otp = '730194'
  const cipher = encryptOtpForOwner(otp, TEST_KEY)
  assert.ok(cipher)
  assert.doesNotMatch(cipher, /730194/)
  assert.equal(decryptOtpForOwner(cipher, TEST_KEY), '730194')
  assert.equal(decryptOtpForOwner(cipher, 'wrong_key'), null)
  assert.equal(decryptOtpForOwner(`${cipher}0`, TEST_KEY), null)
})

test('isOrderReadyForHandover enforces shop pickup and delivery readiness rules', () => {
  assert.equal(isOrderReadyForHandover({ delivery_type: 'pickup', order_status: 'printing' }), false)
  assert.equal(isOrderReadyForHandover({ delivery_type: 'pickup', order_status: 'ready' }), true)
  assert.equal(
    isOrderReadyForHandover({ delivery_type: 'delivery', order_status: 'printing' }),
    false
  )
  assert.equal(
    isOrderReadyForHandover({ delivery_type: 'delivery', order_status: 'out_for_delivery' }),
    true
  )
})
