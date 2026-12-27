// Server-authoritative pricing engine.
// Always fetches active rates from Supabase `pricing` & `service_fees` tables.
// NEVER trusts totals supplied by the client browser.

export const FALLBACK_PRICING_CONFIG = {
  paperRates: {
    A4: {
      bw: { single: 2, double: 1.5 },
      color: { single: 10, double: 8 },
    },
    A3: {
      bw: { single: 5, double: 4 },
      color: { single: 20, double: 16 },
    },
    Legal: {
      bw: { single: 3, double: 2.25 },
      color: { single: 12, double: 10 },
    },
  },
  bindingFees: {
    none: 0,
    staple: 5,
    spiral: 35,
    softcover: 70,
  },
  deliveryFees: {
    pickup: 0,
    near: 25,
    mid: 40,
    far: 60,
  },
  scanningFee: 5,
  minOrderAmount: 0,
  isSampleRates: true,
}

export async function fetchPricingConfigFromDb(supabase) {
  const [{ data: rateRows, error: rateErr }, { data: feeRows, error: feeErr }] = await Promise.all([
    supabase.from('pricing').select('print_type, paper_size, print_sides, price_per_page, active, updated_at').eq('active', true),
    supabase.from('service_fees').select('category, code, amount, active').eq('active', true),
  ])

  if (rateErr || feeErr || !rateRows?.length) {
    return FALLBACK_PRICING_CONFIG
  }

  const paperRates = structuredClone(FALLBACK_PRICING_CONFIG.paperRates)
  for (const row of rateRows) {
    if (paperRates[row.paper_size]?.[row.print_type]) {
      paperRates[row.paper_size][row.print_type][row.print_sides] = Number(row.price_per_page)
    }
  }

  const bindingFees = { ...FALLBACK_PRICING_CONFIG.bindingFees }
  const deliveryFees = { ...FALLBACK_PRICING_CONFIG.deliveryFees }
  let scanningFee = FALLBACK_PRICING_CONFIG.scanningFee
  let minOrderAmount = FALLBACK_PRICING_CONFIG.minOrderAmount
  for (const fee of feeRows || []) {
    if (fee.category === 'binding') bindingFees[fee.code] = Number(fee.amount)
    if (fee.category === 'delivery') deliveryFees[fee.code] = Number(fee.amount)
    if (fee.code === 'scan_per_page') scanningFee = Number(fee.amount)
    if (fee.code === 'min_order') minOrderAmount = Number(fee.amount)
  }

  return {
    paperRates,
    bindingFees,
    deliveryFees,
    scanningFee,
    minOrderAmount,
    isSampleRates: false,
  }
}

export function calculateItemPrice(item, pricingConfig) {
  const cfg = pricingConfig || FALLBACK_PRICING_CONFIG
  const pageCount = Math.max(1, Math.floor(Number(item.pageCount) || 1))
  const copies = Math.max(1, Math.min(500, Math.floor(Number(item.copies) || 1)))
  const paperSize = cfg.paperRates[item.paperSize] ? item.paperSize : 'A4'
  const printType = item.printType === 'color' ? 'color' : 'bw'
  const printSides = item.printSides === 'double' ? 'double' : 'single'
  const binding = Object.hasOwn(cfg.bindingFees, item.binding) ? item.binding : 'none'

  const modeTable = cfg.paperRates[paperSize][printType]
  const singleRate = Number(modeTable.single)
  const effectiveRate = printSides === 'double' ? Number(modeTable.double) : singleRate

  const baseCost = pageCount * singleRate * copies
  const printingCost = Math.round(pageCount * effectiveRate * copies * 100) / 100
  const duplexSavings =
    printSides === 'double' ? Math.max(0, Math.round((baseCost - printingCost) * 100) / 100) : 0
  const bindingCost = Math.round(Number(cfg.bindingFees[binding] || 0) * copies * 100) / 100
  const sheetsPerCopy = printSides === 'double' ? Math.ceil(pageCount / 2) : pageCount
  const totalSheets = sheetsPerCopy * copies
  const subtotal = Math.round((printingCost + bindingCost) * 100) / 100

  return {
    ratePerPage: effectiveRate,
    pageCount,
    copies,
    paperSize,
    printType,
    printSides,
    binding,
    totalSheets,
    printingCost,
    duplexSavings,
    bindingCost,
    subtotal,
  }
}

export function calculateOrderTotals(items, deliveryType, deliveryZone, pricingConfig) {
  const cfg = pricingConfig || FALLBACK_PRICING_CONFIG
  const calculatedItems = items.map((item) => ({
    ...calculateItemPrice(item, cfg),
    name: item.name || 'document',
    fileId: item.fileId || null,
    selectedPages: Array.isArray(item.selectedPages) ? item.selectedPages : [],
    orientation: item.orientation === 'landscape' ? 'landscape' : 'portrait',
    notes: String(item.notes || '').slice(0, 500),
  }))

  const totalPages = calculatedItems.reduce((sum, i) => sum + i.pageCount, 0)
  const totalSheets = calculatedItems.reduce((sum, i) => sum + i.totalSheets, 0)
  const printingCost = Math.round(calculatedItems.reduce((sum, i) => sum + i.printingCost, 0) * 100) / 100
  const duplexSavings = Math.round(calculatedItems.reduce((sum, i) => sum + i.duplexSavings, 0) * 100) / 100
  const bindingCost = Math.round(calculatedItems.reduce((sum, i) => sum + i.bindingCost, 0) * 100) / 100
  const deliveryFee =
    deliveryType === 'delivery'
      ? Number(cfg.deliveryFees[deliveryZone] ?? cfg.deliveryFees.near)
      : 0
  const totalAmount = Math.round((printingCost + bindingCost + deliveryFee) * 100) / 100

  return {
    items: calculatedItems,
    totalPages,
    totalSheets,
    printingCost,
    duplexSavings,
    bindingCost,
    deliveryFee,
    totalAmount,
  }
}
