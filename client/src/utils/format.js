export function formatINR(amount) {
  const num = Number(amount) || 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num)
}

export function formatDateTime(iso, lang = 'en') {
  try {
    return new Intl.DateTimeFormat(lang === 'te' ? 'te-IN' : 'en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function generateOrderId() {
  const num = 1050 + Math.floor(Math.random() * 8900)
  return `QP-${num}`
}

export const ORDER_STATUS_SEQUENCE = [
  'received',
  'reviewing',
  'printing',
  'ready',
  'out_for_delivery',
  'completed',
]

export function getStatusSteps(fulfillment = 'pickup') {
  if (fulfillment === 'delivery') {
    return ['received', 'reviewing', 'printing', 'out_for_delivery', 'completed']
  }
  return ['received', 'reviewing', 'printing', 'ready', 'completed']
}

export function getStatusColorClasses(status) {
  switch (status) {
    case 'completed':
      return 'bg-blue-50 text-blue-700 border-blue-200'
    case 'ready':
    case 'out_for_delivery':
      return 'bg-sky-50 text-sky-700 border-sky-200'
    case 'printing':
      return 'bg-amber-50 text-amber-800 border-amber-200'
    case 'reviewing':
      return 'bg-sky-50 text-sky-700 border-sky-200'
    case 'cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200'
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200'
  }
}
