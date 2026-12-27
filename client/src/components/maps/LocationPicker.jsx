import { AnimatePresence, motion } from 'framer-motion'
import {
  CheckCircle2,
  Clock,
  Crosshair,
  Loader2,
  MapPin,
  Search,
  Store,
  Truck,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../context/AppContext'
import { useLanguage } from '../../context/LanguageContext'
import { formatINR } from '../../utils/format'
import {
  calculateDistanceKm,
  DEFAULT_SHOP_LOCATION,
  deriveDeliveryZone,
  reverseGeocode,
  searchAddresses,
} from '../../utils/geocoding'
import { Button } from '../ui/Button'
import { LocationMap } from './LocationMap'

const COPY = {
  en: {
    searchPlaceholder: 'Search street, area, college, or village…',
    useLocation: 'Use My Location',
    locating: 'Locating…',
    permDenied: 'Location permission denied. You can drag the pin or type your address manually.',
    searchHint: 'Type at least 3 characters to search via OpenStreetMap (Nominatim).',
    selectedCoords: 'Selected Coordinates',
    selectedAddress: 'Selected Address',
    distanceLabel: 'Distance from shop',
    confirmPin: 'Confirm This Location',
    changePin: 'Change Location',
    pinConfirmed: 'Location Confirmed',
    dragTip: 'Tap map or drag the blue marker to adjust your exact doorstep pin.',
    pickupSlots: 'Select Collection Time Slot',
    pickupInstructions: 'Bring your Order Number to the counter when ready. Free express pickup!',
    shopLocationTitle: 'FastPrintout Pickup Counter',
    addressFormTitle: 'Delivery Address Details',
    savedShortcut: 'Use Saved Address',
    name: 'Customer Name',
    phone: 'Phone Number',
    house: 'House / Flat / Building No',
    village: 'Village / Town / Area',
    district: 'District',
    state: 'State',
    pinCode: 'Postal PIN Code (6 digits)',
    landmark: 'Nearby Landmark',
    instructions: 'Additional Delivery Instructions',
    pinInvalid: 'Please enter a valid 6-digit PIN code.',
    requiredMsg: 'Please fill Name, Phone, House No, Village/Area, and District.',
    saveAddressBtn: 'Save Address to Account',
    deliveryCharge: 'Delivery Charge',
  },
  te: {
    searchPlaceholder: 'వీధి, ప్రాంతం, కాలేజీ లేదా గ్రామం వెతకండి…',
    useLocation: 'నా ప్రస్తుత లొకేషన్',
    locating: 'గుర్తిస్తోంది…',
    permDenied: 'లొకేషన్ అనుమతి తిరస్కరించబడింది. పిన్‌ను లాగి లేదా చిరునామాను టైప్ చేయండి.',
    searchHint: 'OpenStreetMap ద్వారా వెతకడానికి కనీసం 3 అక్షరాలు టైప్ చేయండి.',
    selectedCoords: 'ఎంచుకున్న కోఆర్డినేట్లు',
    selectedAddress: 'ఎంచుకున్న చిరునామా',
    distanceLabel: 'షాప్ నుండి దూరం',
    confirmPin: 'ఈ లొకేషన్ నిర్ధారించండి',
    changePin: 'లొకేషన్ మార్చండి',
    pinConfirmed: 'లొకేషన్ నిర్ధారించబడింది',
    dragTip: 'ఖచ్చితమైన ప్రదేశాన్ని ఎంచుకోవడానికి మ్యాప్‌పై నొక్కండి లేదా గ్రీన్ పిన్‌ను లాగండి.',
    pickupSlots: 'పికప్ సమయాన్ని ఎంచుకోండి',
    pickupInstructions: 'సిద్ధమైన తర్వాత మీ ఆర్డర్ నంబర్‌తో కౌంటర్ వద్ద తీసుకోండి. ఉచిత పికప్!',
    shopLocationTitle: 'ఫాస్ట్‌ప్రింటౌట్ పికప్ కౌంటర్',
    addressFormTitle: 'డెలివరీ చిరునామా వివరాలు',
    savedShortcut: 'సేవ్ చేసిన చిరునామా వాడండి',
    name: 'కస్టమర్ పేరు',
    phone: 'ఫోన్ నంబర్',
    house: 'ఇల్లు / ఫ్లాట్ / భవనం నంబర్',
    village: 'గ్రామం / పట్టణం / ప్రాంతం',
    district: 'జిల్లా',
    state: 'రాష్ట్రం',
    pinCode: 'పిన్ కోడ్ (6 అంకెలు)',
    landmark: 'సమీప ల్యాండ్‌మార్క్',
    instructions: 'అదనపు డెలివరీ సూచనలు',
    pinInvalid: 'దయచేసి సరైన 6 అంకెల పిన్ కోడ్ నమోదు చేయండి.',
    requiredMsg: 'దయచేసి పేరు, ఫోన్, ఇంటి నంబర్, గ్రామం/ప్రాంతం మరియు జిల్లా నమోదు చేయండి.',
    saveAddressBtn: 'ఖాతాలో చిరునామా సేవ్ చేయండి',
    deliveryCharge: 'డెలివరీ ఛార్జీ',
  },
}

export function LocationPicker({
  fulfillment,
  onChangeFulfillment,
  pickupSlot,
  onChangePickupSlot,
  addressForm,
  onChangeAddressForm,
  position,
  onChangePosition,
  locationConfirmed,
  onChangeLocationConfirmed,
  deliveryZone,
  onChangeDeliveryZone,
  onSelectSavedAddressId,
  showSaveButton = false,
  onSaveAddress,
}) {
  const { lang, t } = useLanguage()
  const { shopSettings, pricingConfig, addresses } = useApp()
  const c = COPY[lang] || COPY.en
  const shop = shopSettings || DEFAULT_SHOP_LOCATION

  const [searchQuery, setSearchQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [displayAddress, setDisplayAddress] = useState('')
  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState('')
  const [reverseLoading, setReverseLoading] = useState(false)
  const abortRef = useRef(null)

  const currentPos = position || { lat: shop.latitude, lng: shop.longitude }
  const distanceKm = calculateDistanceKm(
    shop.latitude,
    shop.longitude,
    currentPos.lat,
    currentPos.lng
  )

  // Keep delivery zone synchronized with actual pinned distance
  useEffect(() => {
    if (fulfillment === 'delivery' && onChangeDeliveryZone) {
      const nextZone = deriveDeliveryZone(distanceKm)
      if (nextZone !== deliveryZone) onChangeDeliveryZone(nextZone)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [distanceKm, fulfillment])

  // Debounced Nominatim address search (respects public usage policy)
  useEffect(() => {
    if (fulfillment !== 'delivery') return
    const q = searchQuery.trim()
    if (q.length < 3) {
      setResults([])
      setSearchError('')
      return
    }

    const timer = setTimeout(async () => {
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      setSearching(true)
      setSearchError('')
      try {
        const list = await searchAddresses(q, ctrl.signal)
        setResults(list)
      } catch (err) {
        if (err.name !== 'AbortError') {
          setSearchError(err.message)
          setResults([])
        }
      } finally {
        setSearching(false)
      }
    }, 650)

    return () => {
      clearTimeout(timer)
      abortRef.current?.abort()
    }
  }, [searchQuery, fulfillment])

  const applyReverseParts = (addrData) => {
    setDisplayAddress(addrData.displayName || '')
    const p = addrData.parts || {}
    onChangeAddressForm({
      ...addressForm,
      houseNumber: addressForm.houseNumber || p.houseNumber || '',
      village: p.village || addressForm.village || '',
      district: p.district || addressForm.district || '',
      state: p.state || addressForm.state || 'Andhra Pradesh',
      pinCode: p.pinCode || addressForm.pinCode || '',
      landmark: p.landmark || addressForm.landmark || '',
    })
  }

  const handleMarkerMove = async (coords, shouldReverse = false) => {
    onChangePosition?.(coords)
    onChangeLocationConfirmed?.(false)
    setGeoError('')

    if (!shouldReverse) return
    setReverseLoading(true)
    try {
      const resolved = await reverseGeocode(coords.lat, coords.lng)
      applyReverseParts(resolved)
    } catch {
      setDisplayAddress(`${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`)
    } finally {
      setReverseLoading(false)
    }
  }

  const handlePickResult = (item) => {
    setResults([])
    setSearchQuery(item.displayName.split(',').slice(0, 2).join(', '))
    onChangePosition?.({ lat: item.lat, lng: item.lng })
    onChangeLocationConfirmed?.(false)
    applyReverseParts(item)
  }

  const handleUseCurrentLocation = () => {
    setGeoError('')
    if (!navigator.geolocation) {
      setGeoError(c.permDenied)
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        setLocating(false)
        await handleMarkerMove(coords, true)
      },
      () => {
        setLocating(false)
        setGeoError(c.permDenied)
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
    )
  }

  const handleUseSaved = (addrId) => {
    const found = addresses.find((a) => String(a.id) === String(addrId))
    if (!found) return
    onSelectSavedAddressId?.(found.id)
    onChangeAddressForm({
      ...addressForm,
      customerName: found.customer_name || addressForm.customerName || '',
      phone: found.phone || addressForm.phone || '',
      houseNumber: found.house_number || '',
      village: found.village || '',
      district: found.district || '',
      state: found.state || 'Andhra Pradesh',
      pinCode: found.pin_code || '',
      landmark: found.landmark || '',
      deliveryInstructions: found.delivery_instructions || '',
    })
    if (typeof found.latitude === 'number' && typeof found.longitude === 'number') {
      onChangePosition?.({ lat: found.latitude, lng: found.longitude })
      onChangeLocationConfirmed?.(true)
      setDisplayAddress(`${found.house_number}, ${found.village}, ${found.district}`)
    }
  }

  const deliveryFee = pricingConfig.deliveryFees[deliveryZone] ?? pricingConfig.deliveryFees.near

  return (
    <div className="space-y-5 overflow-x-clip">
      {/* Pickup vs Delivery Switch */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[
          { id: 'pickup', icon: Store, title: t.print.pickup, sub: t.print.pickupSub },
          {
            id: 'delivery',
            icon: Truck,
            title: t.print.delivery,
            sub: `${c.deliveryCharge}: ${formatINR(deliveryFee)}`,
          },
        ].map((opt) => {
          const Icon = opt.icon
          const active = fulfillment === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeFulfillment(opt.id)}
              className={`min-h-[68px] text-left p-4 rounded-2xl border-2 flex items-start gap-3 transition-all cursor-pointer ${
                active
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-200 bg-white hover:border-blue-300'
              }`}
            >
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900">{opt.title}</p>
                <p className="text-xs text-slate-500 mt-0.5">{opt.sub}</p>
              </div>
            </button>
          )
        })}
      </div>

      {/* Search + Current Location Controls (Delivery mode only) */}
      {fulfillment === 'delivery' && (
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={c.searchPlaceholder}
                className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none"
              />
              {searching && (
                <Loader2 className="w-4 h-4 text-blue-600 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
              )}

              {/* Search Dropdown */}
              <AnimatePresence>
                {results.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="absolute left-0 right-0 top-12 z-[1200] bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-60 overflow-y-auto"
                  >
                    {results.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handlePickResult(item)}
                        className="w-full px-3.5 py-2.5 text-left text-xs sm:text-sm text-slate-700 hover:bg-blue-50 border-b border-slate-100 last:border-b-0 flex items-start gap-2 cursor-pointer"
                      >
                        <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        <span className="leading-snug">{item.displayName}</span>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Button
              type="button"
              variant="secondary"
              className="h-11 shrink-0"
              disabled={locating}
              onClick={handleUseCurrentLocation}
            >
              {locating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Crosshair className="w-4 h-4" />
              )}
              {locating ? c.locating : c.useLocation}
            </Button>
          </div>

          {geoError && (
            <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              {geoError}
            </p>
          )}
          {searchError && <p className="text-xs font-medium text-amber-700">{searchError}</p>}
          <p className="text-[11px] text-slate-500">{c.dragTip}</p>
        </div>
      )}

      {/* Interactive Leaflet Map */}
      <LocationMap
        mode={fulfillment}
        shopLocation={shop}
        selectedPosition={currentPos}
        onPositionChange={handleMarkerMove}
      />

      {/* OPTION A: SHOP PICKUP DETAILS & TIME SLOTS */}
      {fulfillment === 'pickup' ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-blue-50/50 border border-blue-200 p-4 space-y-4"
        >
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-white border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900">{c.shopLocationTitle}</p>
              <p className="text-xs text-slate-600 mt-0.5">{shop.shop_address}</p>
              <p className="text-[11px] font-semibold text-blue-700 mt-1">{shop.hours}</p>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5 mb-2">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              {c.pickupSlots}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {shop.pickup_slots.map((slot) => {
                const active = pickupSlot === slot
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => onChangePickupSlot?.(slot)}
                    className={`min-h-[42px] px-2.5 py-2 rounded-xl border-2 text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                    }`}
                  >
                    {slot}
                  </button>
                )
              })}
            </div>
          </div>

          <p className="text-xs text-blue-900/90 font-medium">{c.pickupInstructions}</p>
        </motion.div>
      ) : (
        /* OPTION B: DOORSTEP DELIVERY SELECTED LOCATION + FULL ADDRESS FORM */
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          {/* Selected Coordinates, Distance & Confirm Strip */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  {c.selectedAddress}
                </p>
                <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
                  {reverseLoading
                    ? c.locating
                    : displayAddress || `${currentPos.lat.toFixed(5)}, ${currentPos.lng.toFixed(5)}`}
                </p>
                <p className="text-[11px] text-slate-500 font-mono">
                  {c.selectedCoords}: {currentPos.lat.toFixed(5)}, {currentPos.lng.toFixed(5)} •{' '}
                  {c.distanceLabel}: <strong className="text-blue-700">{distanceKm} km</strong> •{' '}
                  <strong className="text-blue-700">{formatINR(deliveryFee)}</strong>
                </p>
              </div>

              <Button
                type="button"
                size="md"
                variant={locationConfirmed ? 'secondary' : 'primary'}
                className="min-h-[44px] shrink-0"
                onClick={() => onChangeLocationConfirmed?.(!locationConfirmed)}
              >
                <CheckCircle2 className="w-4 h-4" />
                {locationConfirmed ? c.changePin : c.confirmPin}
              </Button>
            </div>
          </div>

          {/* Saved Address Quick Selector */}
          {addresses?.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600">{c.savedShortcut}:</span>
              <select
                defaultValue=""
                onChange={(e) => handleUseSaved(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
              >
                <option value="" disabled>
                  — Select —
                </option>
                {addresses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.house_number}, {a.village} ({a.district})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Full Bilingual Address Form (styled like a crisp bottom sheet card on mobile) */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
            <h3 className="font-display font-bold text-sm sm:text-base text-slate-900">
              {c.addressFormTitle}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.house} *</label>
                <input
                  type="text"
                  value={addressForm.houseNumber}
                  onChange={(e) =>
                    onChangeAddressForm({ ...addressForm, houseNumber: e.target.value })
                  }
                  placeholder="H.No 12-4, Room 204"
                  className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.village} *</label>
                <input
                  type="text"
                  value={addressForm.village}
                  onChange={(e) => onChangeAddressForm({ ...addressForm, village: e.target.value })}
                  placeholder="Masahebpeta / Tuni"
                  className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.district} *</label>
                <input
                  type="text"
                  value={addressForm.district}
                  onChange={(e) =>
                    onChangeAddressForm({ ...addressForm, district: e.target.value })
                  }
                  placeholder="Kakinada / Anakapalli"
                  className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.state}</label>
                <input
                  type="text"
                  value={addressForm.state}
                  onChange={(e) => onChangeAddressForm({ ...addressForm, state: e.target.value })}
                  placeholder="Andhra Pradesh"
                  className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.pinCode}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={addressForm.pinCode}
                  onChange={(e) =>
                    onChangeAddressForm({
                      ...addressForm,
                      pinCode: e.target.value.replace(/\D/g, '').slice(0, 6),
                    })
                  }
                  placeholder="531127"
                  className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{c.landmark}</label>
                <input
                  type="text"
                  value={addressForm.landmark}
                  onChange={(e) =>
                    onChangeAddressForm({ ...addressForm, landmark: e.target.value })
                  }
                  placeholder="Near Bus Stop / Library"
                  className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{c.instructions}</label>
              <textarea
                rows={2}
                value={addressForm.deliveryInstructions}
                onChange={(e) =>
                  onChangeAddressForm({ ...addressForm, deliveryInstructions: e.target.value })
                }
                placeholder="Call on arrival, leave at hostel reception…"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 outline-none resize-none"
              />
            </div>

            {showSaveButton && (
              <Button type="button" size="lg" className="w-full min-h-[48px]" onClick={onSaveAddress}>
                {c.saveAddressBtn}
              </Button>
            )}
          </div>
        </motion.div>
      )}
    </div>
  )
}
