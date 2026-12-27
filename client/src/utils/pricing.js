// Configurable QuickPrint pricing configuration (INR ₹).
// Single source of truth used by Landing Rate Card, Quick Estimator, Print Studio, and Admin Console.
// Administrators can override these sample rates at runtime via the Admin Print Desk.

export const DEFAULT_PRICING_CONFIG = {
  currencySymbol: '₹',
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
  isSampleRates: true,
  updatedAt: null,
}

export function normalizePricingConfig(raw) {
  if (!raw || typeof raw !== 'object') return DEFAULT_PRICING_CONFIG
  const paperRates = {}
  for (const size of Object.keys(DEFAULT_PRICING_CONFIG.paperRates)) {
    const defSize = DEFAULT_PRICING_CONFIG.paperRates[size]
    const rawSize = raw.paperRates?.[size] || {}
    paperRates[size] = {
      bw: {
        single: Math.max(0, Number(rawSize.bw?.single ?? defSize.bw.single)),
        double: Math.max(0, Number(rawSize.bw?.double ?? defSize.bw.double)),
      },
      color: {
        single: Math.max(0, Number(rawSize.color?.single ?? defSize.color.single)),
        double: Math.max(0, Number(rawSize.color?.double ?? defSize.color.double)),
      },
    }
  }

  const bindingFees = {}
  for (const key of Object.keys(DEFAULT_PRICING_CONFIG.bindingFees)) {
    bindingFees[key] = Math.max(
      0,
      Number(raw.bindingFees?.[key] ?? DEFAULT_PRICING_CONFIG.bindingFees[key])
    )
  }

  const deliveryFees = {}
  for (const key of Object.keys(DEFAULT_PRICING_CONFIG.deliveryFees)) {
    deliveryFees[key] = Math.max(
      0,
      Number(raw.deliveryFees?.[key] ?? DEFAULT_PRICING_CONFIG.deliveryFees[key])
    )
  }

  return {
    currencySymbol: '₹',
    paperRates,
    bindingFees,
    deliveryFees,
    isSampleRates: raw.isSampleRates ?? false,
    updatedAt: raw.updatedAt || null,
  }
}

/**
 * Calculates itemized print price for a single document job.
 */
export function calculatePrintPrice(
  {
    pageCount = 0,
    colorMode = 'bw',
    paperSize = 'A4',
    printSide = 'single',
    copies = 1,
    binding = 'none',
    fulfillment = 'pickup',
    deliveryZone = 'near',
  },
  pricingConfig = DEFAULT_PRICING_CONFIG
) {
  const cfg = pricingConfig || DEFAULT_PRICING_CONFIG
  const safePages = Math.max(0, Number(pageCount) || 0)
  const safeCopies = Math.max(1, Math.min(500, Math.floor(Number(copies) || 1)))
  const sizeTable = cfg.paperRates[paperSize] || cfg.paperRates.A4
  const modeTable = sizeTable[colorMode] || sizeTable.bw

  const singleRate = modeTable.single
  const effectiveRate = printSide === 'double' ? modeTable.double : modeTable.single

  const basePrintCost = safePages * singleRate * safeCopies
  const printingCost = Math.round(safePages * effectiveRate * safeCopies * 100) / 100
  const duplexSavings =
    printSide === 'double' ? Math.max(0, Math.round((basePrintCost - printingCost) * 100) / 100) : 0

  const sheetsPerCopy = printSide === 'double' ? Math.ceil(safePages / 2) : safePages
  const totalSheets = sheetsPerCopy * safeCopies

  const bindingUnitFee = cfg.bindingFees[binding] ?? 0
  const bindingCost = safePages > 0 ? bindingUnitFee * safeCopies : 0

  const deliveryFee =
    fulfillment === 'delivery' ? (cfg.deliveryFees[deliveryZone] ?? cfg.deliveryFees.near) : 0

  const subtotal = Math.round((printingCost + bindingCost) * 100) / 100
  const total = Math.round((subtotal + deliveryFee) * 100) / 100

  return {
    ratePerPage: effectiveRate,
    safePages,
    safeCopies,
    sheetsPerCopy,
    totalSheets,
    printingCost,
    duplexSavings,
    bindingCost,
    deliveryFee,
    subtotal,
    total,
  }
}

/**
 * Calculates itemized prices across multiple uploaded documents + single fulfillment fee.
 */
export function calculateBatchPrice(
  documents = [],
  fulfillment = 'pickup',
  deliveryZone = 'near',
  pricingConfig = DEFAULT_PRICING_CONFIG
) {
  const cfg = pricingConfig || DEFAULT_PRICING_CONFIG
  const items = documents.map((doc) => {
    const result = calculatePrintPrice(
      {
        pageCount: doc.selectedPages?.length || 0,
        colorMode: doc.config.colorMode,
        paperSize: doc.config.paperSize,
        printSide: doc.config.printSide,
        copies: doc.config.copies,
        binding: doc.config.binding,
        fulfillment: 'pickup',
        deliveryZone,
      },
      cfg
    )
    return { id: doc.id, name: doc.name, ...result }
  })

  const totalPagesSelected = items.reduce((s, i) => s + i.safePages, 0)
  const totalPrintedPages = items.reduce((s, i) => s + i.safePages * i.safeCopies, 0)
  const totalSheets = items.reduce((s, i) => s + i.totalSheets, 0)
  const printingCost = Math.round(items.reduce((s, i) => s + i.printingCost, 0) * 100) / 100
  const duplexSavings = Math.round(items.reduce((s, i) => s + i.duplexSavings, 0) * 100) / 100
  const bindingCost = Math.round(items.reduce((s, i) => s + i.bindingCost, 0) * 100) / 100
  const deliveryFee =
    documents.length > 0 && totalPagesSelected > 0 && fulfillment === 'delivery'
      ? (cfg.deliveryFees[deliveryZone] ?? cfg.deliveryFees.near)
      : 0

  const total = Math.round((printingCost + bindingCost + deliveryFee) * 100) / 100

  return {
    items,
    totalPagesSelected,
    totalPrintedPages,
    totalSheets,
    printingCost,
    duplexSavings,
    bindingCost,
    deliveryFee,
    total,
  }
}
