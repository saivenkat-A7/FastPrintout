import { jsPDF } from 'jspdf'

function maskPhone(phone = '') {
  const digits = String(phone).replace(/\D/g, '')
  if (digits.length < 4) return phone
  return `••••••${digits.slice(-4)}`
}

/**
 * Generates a clean, downloadable FastPrintout PDF receipt containing only necessary info.
 * Never prints sensitive card details or full unmasked personal data unnecessarily.
 */
export function downloadOrderReceiptPdf(order, payment = null) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 48
  const pageWidth = doc.internal.pageSize.getWidth()
  let y = 56

  // Header band (FastPrintout blue theme)
  doc.setFillColor(37, 99, 235)
  doc.rect(0, 0, pageWidth, 94, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(24)
  doc.text('FastPrintout (Fp)', margin, 44)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10.5)
  doc.text('Digital Print Order Receipt', margin, 64)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text(`Order: ${order.id}`, pageWidth - margin, 46, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.text(new Date(order.createdAt || Date.now()).toLocaleString('en-IN'), pageWidth - margin, 64, {
    align: 'right',
  })

  y = 126
  doc.setTextColor(15, 23, 42)

  // Customer & Fulfillment Box
  doc.setFillColor(248, 250, 249)
  doc.roundedRect(margin, y, pageWidth - margin * 2, 76, 8, 8, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('Customer Details', margin + 16, y + 22)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Name: ${order.customerName || 'Customer'}`, margin + 16, y + 40)
  doc.text(`Phone: ${maskPhone(order.customerPhone)}`, margin + 16, y + 56)

  const midX = pageWidth / 2 + 12
  doc.setFont('helvetica', 'bold')
  doc.text('Fulfillment', midX, y + 22)
  doc.setFont('helvetica', 'normal')
  const fulLabel = order.fulfillment === 'delivery' ? 'Doorstep Delivery' : 'Store Pickup'
  doc.text(fulLabel, midX, y + 40)
  const detailLine =
    order.fulfillment === 'delivery'
      ? String(order.address || '').slice(0, 42)
      : `Slot: ${order.pickupSlot || 'ASAP (15-30 min)'}`
  doc.text(detailLine, midX, y + 56)

  y += 106

  // Print Details
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('Printing Details', margin, y)
  y += 16
  doc.setDrawColor(226, 232, 240)
  doc.line(margin, y, pageWidth - margin, y)
  y += 20

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  const rows = [
    ['Document', String(order.fileName || 'Document').slice(0, 58)],
    ['Pages Selected', `${order.selectedPages?.length || order.totalPages || 1} page(s)`],
    ['Copies', String(order.copies || 1)],
    ['Print Mode', order.colorMode === 'color' ? 'Full Colour' : 'Black & White'],
    ['Paper Size', order.paperSize || 'A4'],
    ['Sides', order.printSide === 'double' ? 'Double-sided (Duplex)' : 'Single-sided'],
    ['Orientation', order.orientation === 'landscape' ? 'Landscape' : 'Portrait'],
    ['Binding', order.binding || 'none'],
  ]

  for (const [label, value] of rows) {
    doc.setTextColor(71, 85, 105)
    doc.text(label, margin, y)
    doc.setTextColor(15, 23, 42)
    doc.setFont('helvetica', 'bold')
    doc.text(value, pageWidth - margin, y, { align: 'right' })
    doc.setFont('helvetica', 'normal')
    y += 19
  }

  y += 16

  // Price Breakdown
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(15, 23, 42)
  doc.text('Itemized Price Breakdown', margin, y)
  y += 16
  doc.line(margin, y, pageWidth - margin, y)
  y += 20

  const p = order.pricing || {}
  const priceRows = [
    ['Printing Charges', `Rs. ${Number(p.printingCost || 0).toFixed(2)}`],
    ...(Number(p.duplexSavings || 0) > 0
      ? [['Duplex Savings', `- Rs. ${Number(p.duplexSavings).toFixed(2)}`]]
      : []),
    ['Binding / Finishing', `Rs. ${Number(p.bindingCost || 0).toFixed(2)}`],
    ['Delivery Charge', `Rs. ${Number(p.deliveryFee || 0).toFixed(2)}`],
  ]

  doc.setFontSize(10)
  for (const [label, value] of priceRows) {
    doc.setTextColor(71, 85, 105)
    doc.text(label, margin, y)
    doc.setTextColor(15, 23, 42)
    doc.text(value, pageWidth - margin, y, { align: 'right' })
    y += 19
  }

  y += 6
  doc.line(margin, y, pageWidth - margin, y)
  y += 24
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(4, 120, 87)
  doc.text('Total Payable', margin, y)
  doc.text(`Rs. ${Number(p.total || 0).toFixed(2)}`, pageWidth - margin, y, { align: 'right' })

  y += 42

  // Payment Summary
  const payStatus = String(payment?.payment_status || order.paymentStatus || 'pending').toUpperCase()
  const payMethod = String(payment?.payment_method || (order.fulfillment === 'delivery' ? 'cash_on_delivery' : 'pay_at_shop')).replaceAll('_', ' ')
  const payRef = payment?.razorpay_payment_id || payment?.payment_reference || 'N/A'

  doc.setFillColor(236, 253, 245)
  doc.roundedRect(margin, y, pageWidth - margin * 2, 74, 8, 8, 'F')
  doc.setFontSize(10)
  doc.setTextColor(6, 78, 59)
  doc.setFont('helvetica', 'bold')
  doc.text('Payment Information', margin + 16, y + 22)
  doc.setFont('helvetica', 'normal')
  doc.text(`Method: ${payMethod}`, margin + 16, y + 40)
  doc.text(`Status: ${payStatus}`, margin + 16, y + 56)
  doc.text(`Transaction Ref: ${payRef}`, pageWidth - margin - 16, y + 48, { align: 'right' })

  // Footer
  doc.setFontSize(8.5)
  doc.setTextColor(100, 116, 139)
  doc.text(
    'Thank you for printing with FastPrintout. Keep this receipt for order pickup or support.',
    pageWidth / 2,
    doc.internal.pageSize.getHeight() - 36,
    { align: 'center' }
  )

  doc.save(`FastPrintout-Receipt-${order.id}.pdf`)
}
