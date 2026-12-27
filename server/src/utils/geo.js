export const DEFAULT_SHOP_SETTINGS = {
  id: 1,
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

export function deriveDeliveryZoneFromDistance(distanceKm) {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return 'near'
  if (distanceKm <= 2) return 'near'
  if (distanceKm <= 5) return 'mid'
  return 'far'
}

export function isValidCoordinatePair(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  )
}

export async function fetchShopSettings(supabase) {
  if (!supabase) return DEFAULT_SHOP_SETTINGS
  const { data, error } = await supabase
    .from('shop_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle()
  if (error || !data) return DEFAULT_SHOP_SETTINGS
  return {
    ...DEFAULT_SHOP_SETTINGS,
    ...data,
    pickup_slots: Array.isArray(data.pickup_slots) && data.pickup_slots.length > 0
      ? data.pickup_slots
      : DEFAULT_SHOP_SETTINGS.pickup_slots,
  }
}
