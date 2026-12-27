import crypto from 'node:crypto'

export const ALLOWED_STATUS_TRANSITIONS = {
  received: ['reviewing', 'printing', 'cancelled'],
  reviewing: ['printing', 'cancelled'],
  printing: ['ready', 'out_for_delivery', 'cancelled'],
  ready: ['completed', 'cancelled'],
  out_for_delivery: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
}

export const ALL_STATUSES = Object.keys(ALLOWED_STATUS_TRANSITIONS)

export function canTransitionStatus(fromStatus, toStatus) {
  if (fromStatus === toStatus) return true
  const allowed = ALLOWED_STATUS_TRANSITIONS[fromStatus]
  return Array.isArray(allowed) && allowed.includes(toStatus)
}

export function generateOrderNumber() {
  const num = 1000 + crypto.randomInt(0, 9000)
  const suffix = crypto.randomBytes(1).toString('hex').toUpperCase()
  return `QP-${num}${suffix}`
}

export function sanitizeFilename(original = 'document') {
  return (
    String(original)
      .replace(/[/\\]/g, '_')
      .replace(/\.\.+/g, '_')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/^[._-]+/, '')
      .replace(/_+/g, '_')
      .slice(0, 90) || 'document'
  )
}
