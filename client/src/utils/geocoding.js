// OpenStreetMap Nominatim helper with strict rate-limit/cache hygiene.
// Never call continuously while panning/dragging — call on debounced search or dragend only.

const SEARCH_CACHE = new Map()
const REVERSE_CACHE = new Map()
const CACHE_STORAGE_KEY = 'quickprint_geo_cache_v1'

export const DEFAULT_SHOP_LOCATION = {
  shop_name: 'FastPrintout Express Hub',
  shop_address: 'Masahebpeta, Payakaropeta mandalam, Tuni, Andhra Pradesh 531127, Near Hanuman Temple',
  hours: 'Mon – Sun: 8:30 AM – 9:30 PM',
  latitude: 17.349,
  longitude: 82.556,
  max_delivery_km: 8,
  pickup_slots: [
    'ASAP (15-30 min)',
    '10:00 AM - 11:00 AM',
    '12:00 PM - 1:00 PM',
    '3:00 PM - 4:00 PM',
    '5:30 PM - 6:30 PM',
    '7:30 PM - 8:30 PM',
  ],
}

export function calculateDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(R * c * 100) / 100
}

export function deriveDeliveryZone(distanceKm) {
  if (!Number.isFinite(distanceKm) || distanceKm <= 2) return 'near'
  if (distanceKm <= 5) return 'mid'
  return 'far'
}

function loadSessionCache(key) {
  try {
    const raw = sessionStorage.getItem(CACHE_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed[key] || null
  } catch {
    return null
  }
}

function saveSessionCache(key, value) {
  try {
    const raw = sessionStorage.getItem(CACHE_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    const keys = Object.keys(parsed)
    if (keys.length > 40) delete parsed[keys[0]]
    parsed[key] = value
    sessionStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(parsed))
  } catch {
    // ignore quota errors
  }
}

function extractAddressParts(addr = {}) {
  return {
    houseNumber: addr.house_number || addr.building || '',
    village:
      addr.suburb || addr.neighbourhood || addr.village || addr.town || addr.city_district || addr.city || '',
    district: addr.state_district || addr.county || addr.city || '',
    state: addr.state || 'Andhra Pradesh',
    pinCode: /^\d{6}$/.test(String(addr.postcode || '').trim()) ? String(addr.postcode).trim() : '',
    landmark: addr.amenity || addr.road || '',
  }
}

export async function searchAddresses(query, signal) {
  const cleaned = String(query || '').trim()
  if (cleaned.length < 3) return []

  const cacheKey = `s:${cleaned.toLowerCase()}`
  if (SEARCH_CACHE.has(cacheKey)) return SEARCH_CACHE.get(cacheKey)
  const stored = loadSessionCache(cacheKey)
  if (stored) {
    SEARCH_CACHE.set(cacheKey, stored)
    return stored
  }

  const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=in&q=${encodeURIComponent(
    cleaned
  )}`

  const res = await fetch(url, {
    signal,
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) throw new Error('Address search is temporarily busy. You can drag the pin or type manually.')

  const data = await res.json()
  const mapped = (Array.isArray(data) ? data : []).map((item) => ({
    id: item.place_id,
    displayName: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon),
    parts: extractAddressParts(item.address),
  }))

  SEARCH_CACHE.set(cacheKey, mapped)
  saveSessionCache(cacheKey, mapped)
  return mapped
}

export async function reverseGeocode(lat, lng, signal) {
  const key = `r:${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`
  if (REVERSE_CACHE.has(key)) return REVERSE_CACHE.get(key)
  const stored = loadSessionCache(key)
  if (stored) {
    REVERSE_CACHE.set(key, stored)
    return stored
  }

  const url = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${encodeURIComponent(
    lat
  )}&lon=${encodeURIComponent(lng)}`

  const res = await fetch(url, {
    signal,
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) throw new Error('Could not resolve address automatically.')

  const data = await res.json()
  const result = {
    displayName: data.display_name || `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`,
    parts: extractAddressParts(data.address),
  }

  REVERSE_CACHE.set(key, result)
  saveSessionCache(key, result)
  return result
}
