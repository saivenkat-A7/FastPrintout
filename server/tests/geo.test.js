import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calculateDistanceKm,
  deriveDeliveryZoneFromDistance,
  isValidCoordinatePair,
} from '../src/utils/geo.js'

test('calculateDistanceKm computes accurate Haversine distances', () => {
  // Same point = 0 km
  assert.equal(calculateDistanceKm(17.385, 78.4867, 17.385, 78.4867), 0)
  // Hyderabad Charminar (~3.5 km from central point)
  const dist = calculateDistanceKm(17.385, 78.4867, 17.3616, 78.4747)
  assert.ok(dist > 2.5 && dist < 3.5, `Expected ~2.9km, got ${dist}`)
})

test('deriveDeliveryZoneFromDistance assigns near/mid/far zones server-side', () => {
  assert.equal(deriveDeliveryZoneFromDistance(0.8), 'near')
  assert.equal(deriveDeliveryZoneFromDistance(2), 'near')
  assert.equal(deriveDeliveryZoneFromDistance(3.4), 'mid')
  assert.equal(deriveDeliveryZoneFromDistance(5), 'mid')
  assert.equal(deriveDeliveryZoneFromDistance(7.2), 'far')
})

test('isValidCoordinatePair rejects out-of-bounds or non-numeric coordinates', () => {
  assert.equal(isValidCoordinatePair(17.385, 78.4867), true)
  assert.equal(isValidCoordinatePair(95, 78.4867), false)
  assert.equal(isValidCoordinatePair(17.385, 190), false)
  assert.equal(isValidCoordinatePair(null, 78.4867), false)
  assert.equal(isValidCoordinatePair('17.385', 78.4867), false)
})
