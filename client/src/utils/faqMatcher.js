const KNOWLEDGE = [
  {
    keywords: ['upload', 'pdf', 'jpg', 'png', 'file', 'format', 'అప్‌లోడ్', 'ఫైల్', 'ఫార్మాట్'],
    en: 'Open Print Studio, drag and drop PDF, JPG, or PNG files (up to 25 MB each), or click "Choose File". You can upload multiple files, preview pages, and remove or replace them anytime.',
    te: 'ప్రింట్ స్టూడియో తెరిచి PDF, JPG లేదా PNG ఫైళ్లను (25 MB వరకు) డ్రాగ్ & డ్రాప్ చేయండి లేదా "ఫైల్ ఎంచుకోండి" నొక్కండి. ఒకేసారి ఎక్కువ ఫైళ్లు అప్‌లోడ్ చేయవచ్చు.',
  },
  {
    keywords: ['rate', 'price', 'cost', 'bw', 'black', 'color', 'colour', 'ధర', 'ఖర్చు', 'రేటు', 'కలర్'],
    en: 'Sample A4 rates: ₹2/page (B&W single), ₹1.50/page (B&W double-sided), ₹10/page (Colour single), and ₹8/page (Colour double-sided). Check the Pricing section for A3, Legal, and admin-updated rates.',
    te: 'నమూనా A4 ధరలు: B&W సింగిల్ ₹2/పేజీ, B&W డబుల్ ₹1.50/పేజీ, కలర్ సింగిల్ ₹10/పేజీ, కలర్ డబుల్ ₹8/పేజీ. A3 మరియు Legal ధరలు ప్రైసింగ్ విభాగంలో ఉన్నాయి.',
  },
  {
    keywords: ['cancel', 'stop', 'delete order', 'రద్దు', 'క్యాన్సిల్'],
    en: 'You can cancel an order while it is in Received, Reviewing, or Printing status from Account → Order History.',
    te: 'ఆర్డర్ Received, Reviewing లేదా Printing దశలో ఉన్నప్పుడు ఖాతా → ఆర్డర్ చరిత్ర నుండి రద్దు చేయవచ్చు.',
  },
  {
    keywords: ['track', 'where', 'status', 'order', 'ట్రాక్', 'ఆర్డర్', 'ఎక్కడ'],
    en: 'Open Track Order and enter your Order Number (e.g., FP202612270001) to see live status. Sign in first to track your personal orders directly in chat.',
    te: 'ట్రాక్ ఆర్డర్ పేజీలో మీ ఆర్డర్ నంబర్ (ఉదా: FP202612270001) నమోదు చేసి లైవ్ స్టేటస్ చూడవచ్చు.',
  },
  {
    keywords: ['pickup', 'delivery', 'time', 'fast', 'location', 'map', 'address', 'పికప్', 'డెలివరీ', 'సమయం', 'లొకేషన్'],
    en: 'Store pickup is FREE and ready in about 15–30 minutes. Local doorstep delivery starts at ₹25 (<2 km). Save delivery addresses in your Account page.',
    te: 'షాప్ పికప్ ఉచితం (15–30 నిమిషాల్లో సిద్ధం). డోర్‌స్టెప్ డెలివరీ ₹25 నుండి ప్రారంభమవుతుంది.',
  },
  {
    keywords: ['safe', 'private', 'privacy', 'secure', 'ocr', 'ai', 'gemini', 'సురక్షిత', 'ప్రైవసీ', 'భద్రత', 'స్కాన్'],
    en: 'Documents stay private in encrypted storage. OCR runs locally in your browser by default, and nothing is sent to Gemini without your explicit consent.',
    te: 'మీ డాక్యుమెంట్లు ప్రైవేట్ స్టోరేజ్‌లో సురక్షితంగా ఉంటాయి. OCR మీ బ్రౌజర్‌లోనే జరుగుతుంది; మీ అనుమతి లేకుండా ఏదీ Gemini కు పంపబడదు.',
  },
  {
    keywords: ['error', 'problem', 'fail', 'slow', 'blur', 'blank', 'సమస్య', 'లోపం'],
    en: 'Ensure files are PDF, JPG, or PNG under 25 MB. Printing always works reliably even when AI features are offline.',
    te: 'ఫైల్ 25 MB లోపు PDF, JPG లేదా PNG అని నిర్ధారించుకోండి. AI ఆఫ్‌లైన్‌లో ఉన్నా ప్రింటింగ్ ఎప్పుడూ పనిచేస్తుంది.',
  },
]

export function answerFromFaq(query, lang = 'en') {
  const q = (query || '').toLowerCase().trim()
  if (!q) {
    return lang === 'te'
      ? 'దయచేసి ప్రింటింగ్ ధరలు, పేజీలు, పికప్ లేదా డెలివరీ గురించి మీ ప్రశ్నను టైప్ చేయండి.'
      : 'Please type a question about printing rates, page selection, pickup, or delivery.'
  }

  let best = null
  let bestScore = 0
  for (const item of KNOWLEDGE) {
    const score = item.keywords.reduce((acc, kw) => acc + (q.includes(kw) ? 1 : 0), 0)
    if (score > bestScore) {
      bestScore = score
      best = item
    }
  }

  if (best && bestScore > 0) {
    return lang === 'te' ? best.te : best.en
  }

  return lang === 'te'
    ? 'మంచి ప్రశ్న! నేను అప్‌లోడ్, ధరలు, డూప్లెక్స్ తగ్గింపులు, ఆర్డర్ ట్రాకింగ్, రద్దు, పికప్ మరియు డెలివరీ గురించి వెంటనే సహాయం చేయగలను.'
    : 'Great question! I can help with uploading documents, rates, duplex savings, order tracking, cancellation, and pickup/delivery times.'
}
