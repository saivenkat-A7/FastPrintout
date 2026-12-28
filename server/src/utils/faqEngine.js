import { FALLBACK_PRICING_CONFIG } from './pricing.js'

const STATUS_NEXT_STEP = {
  en: {
    received: 'Next step: our staff will review margins, page count, and colour settings shortly.',
    reviewing: 'Next step: your file goes into the laser print queue.',
    printing: 'Next step: once printed and bound, we will mark it ready for pickup or dispatch it.',
    ready: 'Next step: please visit the FastPrintout counter with your Order Number to collect it.',
    out_for_delivery: 'Next step: our delivery partner is on the way to your address.',
    completed: 'Your order has been delivered/picked up. Thank you for printing with FastPrintout!',
    cancelled: 'This order was cancelled. You can reorder anytime from your Account or Print Studio.',
  },
  te: {
    received: 'తర్వాతి దశ: మా సిబ్బంది త్వరలోనే పేజీలు మరియు కలర్ సెట్టింగ్స్ పరిశీలిస్తారు.',
    reviewing: 'తర్వాతి దశ: మీ ఫైల్ ప్రింటింగ్ క్యూలో చేరుతుంది.',
    printing: 'తర్వాతి దశ: ప్రింట్ పూర్తయ్యాక పికప్‌కు సిద్ధమని చూపిస్తాము లేదా డెలివరీకి పంపుతాము.',
    ready: 'తర్వాతి దశ: మీ ఆర్డర్ నంబర్‌తో క్విక్‌ప్రింట్ కౌంటర్ వద్ద తీసుకోండి.',
    out_for_delivery: 'తర్వాతి దశ: మా డెలివరీ పార్టనర్ మీ చిరునామా వైపు వస్తున్నారు.',
    completed: 'మీ ఆర్డర్ పూర్తయింది. క్విక్‌ప్రింట్ ఉపయోగించినందుకు ధన్యవాదాలు!',
    cancelled: 'ఈ ఆర్డర్ రద్దు చేయబడింది. మీరు ఎప్పుడైనా మళ్లీ ఆర్డర్ చేయవచ్చు.',
  },
}

export function getOrderNextStep(status, lang = 'en') {
  const table = STATUS_NEXT_STEP[lang] || STATUS_NEXT_STEP.en
  return table[status] || table.received
}

export function isOrderTrackingQuestion(text = '') {
  const q = text.toLowerCase()
  return (
    /(where|status|track|find|check).*order|my order|qp-\d+/i.test(q) ||
    /ఆర్డర్|ఎక్కడ|ట్రాక్|స్టేటస్/.test(q)
  )
}

export function extractOrderNumberAndLast4(text = '') {
  const orderMatch = text.match(/\b(QP-\d{4}[A-F0-9]{0,2})\b/i)
  const phoneMatch = text.match(/(?:last\s*4|phone|digits?|ending|చివరి)?\s*(\d{4})\b/i)
  const orderNumber = orderMatch ? orderMatch[1].toUpperCase() : null
  // Avoid matching the 4 digits inside QP-1042 as the phone digits
  let last4 = null
  if (phoneMatch) {
    const candidate = phoneMatch[1]
    if (!orderNumber || !orderNumber.endsWith(candidate)) {
      last4 = candidate
    } else {
      const allFourDigits = text.match(/\b\d{4}\b/g) || []
      const other = allFourDigits.find((d) => !orderNumber.includes(d))
      if (other) last4 = other
    }
  }
  return { orderNumber, last4 }
}

export function answerFaq(query = '', lang = 'en', pricing = FALLBACK_PRICING_CONFIG) {
  const q = String(query || '').toLowerCase()
  const a4 = pricing?.paperRates?.A4 || FALLBACK_PRICING_CONFIG.paperRates.A4
  const bind = pricing?.bindingFees || FALLBACK_PRICING_CONFIG.bindingFees
  const del = pricing?.deliveryFees || FALLBACK_PRICING_CONFIG.deliveryFees

  const topics = [
    {
      keys: ['upload', 'pdf', 'jpg', 'png', 'file', 'attach', 'అప్‌లోడ్', 'ఫైల్', 'ఫార్మాట్'],
      en: 'To upload documents: open Print Studio, drag and drop your PDF, JPG, or PNG files (up to 25 MB each), or click "Choose File". You can upload multiple files at once, preview every page, and remove or replace files anytime.',
      te: 'డాక్యుమెంట్లు అప్‌లోడ్ చేయడానికి: ప్రింట్ స్టూడియో తెరిచి PDF, JPG లేదా PNG ఫైళ్లను (25 MB వరకు) డ్రాగ్ & డ్రాప్ చేయండి లేదా "ఫైల్ ఎంచుకోండి" నొక్కండి. ఒకేసారి ఎక్కువ ఫైళ్లు అప్‌లోడ్ చేసి, ప్రతి పేజీ ప్రివ్యూ చూడవచ్చు.',
    },
    {
      keys: ['option', 'colour', 'color', 'bw', 'black', 'double', 'single', 'side', 'orientation', 'portrait', 'landscape', 'copies', 'bind', 'ఆప్షన్', 'కలర్', 'డబుల్', 'సింగిల్', 'కాపీ', 'బైండింగ్'],
      en: `In Print Studio Step 2, choose B&W or Colour, paper size (A4, A3, Legal), single or double-sided (automatic duplex savings!), portrait/landscape orientation, copies, and binding (Staple ₹${bind.staple}, Spiral ₹${bind.spiral}, Soft Cover ₹${bind.softcover}).`,
      te: `ప్రింట్ స్టూడియో దశ 2 లో B&W లేదా కలర్, పేపర్ సైజ్ (A4, A3, Legal), సింగిల్ లేదా డబుల్-సైడెడ్, పోర్ట్రెయిట్/ల్యాండ్‌స్కేప్, కాపీలు మరియు బైండింగ్ (స్టేపుల్ ₹${bind.staple}, స్పైరల్ ₹${bind.spiral}, సాఫ్ట్ కవర్ ₹${bind.softcover}) ఎంచుకోవచ్చు.`,
    },
    {
      keys: ['price', 'prices', 'pricing', 'rate', 'rates', 'cost', 'how much', 'charge', 'fee', 'ధర', 'ధరలు', 'ఖర్చు', 'రేటు', 'ఎంత'],
      weight: 2,
      en: `Current A4 rates: B&W single ₹${a4.bw.single}/pg, B&W double ₹${a4.bw.double}/pg, Colour single ₹${a4.color.single}/pg, Colour double ₹${a4.color.double}/pg. Binding: Staple ₹${bind.staple}, Spiral ₹${bind.spiral}, Soft Cover ₹${bind.softcover}. Pickup is FREE; local delivery starts at ₹${del.near}.`,
      te: `ప్రస్తుత A4 ధరలు: B&W సింగిల్ ₹${a4.bw.single}/పేజీ, B&W డబుల్ ₹${a4.bw.double}/పేజీ, కలర్ సింగిల్ ₹${a4.color.single}/పేజీ, కలర్ డబుల్ ₹${a4.color.double}/పేజీ. బైండింగ్: స్టేపుల్ ₹${bind.staple}, స్పైరల్ ₹${bind.spiral}, సాఫ్ట్ కవర్ ₹${bind.softcover}. పికప్ ఉచితం; డెలివరీ ₹${del.near} నుండి ప్రారంభమవుతుంది.`,
    },
    {
      keys: ['location', 'map', 'address', 'pin', 'gps', 'లొకేషన్', 'మ్యాప్', 'చిరునామా'],
      en: 'For doorstep delivery, enter your address/landmark in Print Studio Step 3 (and save addresses in your Account page for fast reuse). An interactive OpenStreetMap pin picker is coming in the next phase.',
      te: 'డోర్‌స్టెప్ డెలివరీ కోసం ప్రింట్ స్టూడియో దశ 3 లో మీ చిరునామా/ల్యాండ్‌మార్క్ నమోదు చేయండి. మీ ఖాతాలో చిరునామాలను సేవ్ కూడా చేసుకోవచ్చు. తదుపరి దశలో OpenStreetMap పిన్ పికర్ అందుబాటులోకి వస్తుంది.',
    },
    {
      keys: ['pickup', 'delivery', 'time', 'fast', 'when', 'hours', 'పికప్', 'డెలివరీ', 'సమయం'],
      en: `Store pickup is FREE and ready in about 15–30 minutes (8:30 AM – 9:30 PM). Local doorstep delivery costs ₹${del.near} (<2 km), ₹${del.mid} (2–5 km), or ₹${del.far} (5–8 km) and arrives in 45–90 minutes.`,
      te: `షాప్ పికప్ ఉచితం మరియు 15–30 నిమిషాల్లో సిద్ధమవుతుంది (ఉ 8:30 – రా 9:30). డోర్‌స్టెప్ డెలివరీ ఛార్జీలు: <2 కి.మీ ₹${del.near}, 2–5 కి.మీ ₹${del.mid}, 5–8 కి.మీ ₹${del.far} (45–90 నిమిషాల్లో).`,
    },
    {
      keys: ['cancel', 'refund', 'stop', 'delete order', 'రద్దు', 'క్యాన్సిల్'],
      en: 'You can cancel an order while it is in "Received", "Reviewing", or "Printing" status from your Account → Order History page. Once marked Ready, Out for Delivery, or Completed, it cannot be cancelled online.',
      te: 'ఆర్డర్ "Received", "Reviewing" లేదా "Printing" దశలో ఉన్నప్పుడు మీ ఖాతా → ఆర్డర్ చరిత్ర నుండి రద్దు చేయవచ్చు. సిద్ధమైన తర్వాత లేదా డెలివరీకి బయలుదేరిన తర్వాత ఆన్‌లైన్‌లో రద్దు చేయలేరు.',
    },
    {
      keys: ['track', 'where', 'status', 'progress', 'ట్రాక్', 'స్టేటస్', 'ఎక్కడ'],
      en: 'Open Track Order and enter your Order Number (e.g., FP202612270001) to see live status. You can also ask me "Where is my order?" right here!',
      te: 'ట్రాక్ ఆర్డర్ పేజీలో మీ ఆర్డర్ నంబర్ (ఉదా: FP202612270001) నమోదు చేసి లైవ్ స్టేటస్ చూడవచ్చు. లేదా ఇక్కడే "నా ఆర్డర్ ఎక్కడ ఉంది?" అని అడగండి!',
    },
    {
      keys: ['error', 'problem', 'fail', 'slow', 'stuck', 'blank', 'blur', 'ocr', 'scan', 'సమస్య', 'లోపం', 'పనిచేయ'],
      en: 'Common fixes: (1) Make sure files are PDF, JPG, or PNG under 25 MB. (2) If PDF preview looks slow, refresh and try again. (3) Local OCR works best on sharp, bright scans—if the AI scanner is offline, printing still works completely normally!',
      te: 'సాధారణ పరిష్కారాలు: (1) ఫైల్ 25 MB లోపు PDF, JPG లేదా PNG అని నిర్ధారించుకోండి. (2) PDF ప్రివ్యూ ఆలస్యమైతే పేజీ రీఫ్రెష్ చేయండి. (3) స్పష్టమైన స్కాన్‌లపై OCR బాగా పనిచేస్తుంది — AI లేకపోయినా ప్రింటింగ్ ఎప్పుడూ పనిచేస్తుంది!',
    },
    {
      keys: ['safe', 'private', 'privacy', 'secure', 'data', 'సురక్షిత', 'ప్రైవసీ', 'భద్రత'],
      en: 'Your documents stay private in encrypted storage (short-lived signed URLs for owner & admin only) and are automatically deleted after retention expires. OCR runs locally in your browser by default, and nothing is sent to Gemini without your explicit consent.',
      te: 'మీ డాక్యుమెంట్లు ప్రైవేట్ స్టోరేజ్‌లో సురక్షితంగా ఉంటాయి (యజమాని & అడ్మిన్‌కు మాత్రమే). OCR డిఫాల్ట్‌గా మీ బ్రౌజర్‌లోనే జరుగుతుంది; మీ అనుమతి లేకుండా ఏదీ Gemini కు పంపబడదు.',
    },
  ]

  let best = null
  let bestScore = 0
  for (const item of topics) {
    const w = item.weight || 1
    const score = item.keys.reduce((acc, k) => acc + (q.includes(k) ? w : 0), 0)
    if (score > bestScore) {
      bestScore = score
      best = item
    }
  }

  if (best && bestScore > 0) {
    return lang === 'te' ? best.te : best.en
  }

  return lang === 'te'
    ? 'నేను అప్‌లోడ్, ప్రింట్ ఆప్షన్స్, ధరలు, లొకేషన్, పికప్/డెలివరీ, ఆర్డర్ ట్రాకింగ్, రద్దు మరియు సాంకేతిక సమస్యలపై సహాయం చేయగలను. మీ ప్రశ్నను మరో విధంగా అడగండి!'
    : 'I can help with uploading documents, print options, pricing, locations, pickup/delivery, order tracking, cancellations, and common issues. Try asking one of the quick questions below!'
}
