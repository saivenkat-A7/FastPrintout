import { MapPin, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LocationPicker } from '../components/maps/LocationPicker'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { PageTransition } from '../components/ui/MotionPrimitives'
import { useApp } from '../context/AppContext'
import { useLanguage } from '../context/LanguageContext'
import { DEFAULT_SHOP_LOCATION } from '../utils/geocoding'

export function LocationPage() {
  const { lang } = useLanguage()
  const { shopSettings, addresses, saveAddress, deleteAddress, user, addToast } = useApp()
  const navigate = useNavigate()
  const shop = shopSettings || DEFAULT_SHOP_LOCATION

  const [fulfillment, setFulfillment] = useState('delivery')
  const [pickupSlot, setPickupSlot] = useState(shop.pickup_slots[0])
  const [position, setPosition] = useState({ lat: shop.latitude, lng: shop.longitude })
  const [locationConfirmed, setLocationConfirmed] = useState(false)
  const [deliveryZone, setDeliveryZone] = useState('near')
  const [addressForm, setAddressForm] = useState({
    customerName: user?.name || '',
    phone: user?.phone || '',
    houseNumber: '',
    village: '',
    district: '',
    state: 'Andhra Pradesh',
    pinCode: '',
    landmark: '',
    deliveryInstructions: '',
  })

  const handleSave = async () => {
    if (!user) {
      addToast(
        lang === 'te'
          ? 'చిరునామా సేవ్ చేయడానికి దయచేసి సైన్ ఇన్ లేదా సైన్ అప్ చేయండి.'
          : 'Please sign in or create an account to save your address.',
        'info'
      )
      navigate('/account?next=/location')
      return
    }
    if (!addressForm.houseNumber.trim() || !addressForm.village.trim() || !addressForm.district.trim()) {
      addToast(
        lang === 'te'
          ? 'ఇంటి నంబర్, గ్రామం/ప్రాంతం మరియు జిల్లా తప్పనిసరి.'
          : 'House number, village/area, and district are required.',
        'error'
      )
      return
    }
    if (addressForm.pinCode && !/^\d{6}$/.test(addressForm.pinCode)) {
      addToast(
        lang === 'te' ? 'సరైన 6 అంకెల పిన్ కోడ్ ఇవ్వండి.' : 'Please enter a valid 6-digit PIN code.',
        'error'
      )
      return
    }
    try {
      await saveAddress({
        ...addressForm,
        latitude: position.lat,
        longitude: position.lng,
      })
      setLocationConfirmed(true)
      addToast(lang === 'te' ? 'చిరునామా విజయవంతంగా సేవ్ చేయబడింది!' : 'Location & address saved!')
    } catch (err) {
      addToast(err?.message || 'Could not save address.', 'error')
    }
  }

  return (
    <PageTransition className="py-8 sm:py-12 pb-28 md:pb-14 bg-slate-50/50 min-h-[calc(100vh-4rem)] overflow-x-clip">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div>
          <Badge tone="emerald" className="mb-2">
            OpenStreetMap + Leaflet
          </Badge>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            {lang === 'te' ? 'లొకేషన్ & డెలివరీ ఎంపిక' : 'Location & Delivery Picker'}
          </h1>
          <p className="mt-1 text-sm sm:text-base text-slate-600">
            {lang === 'te'
              ? 'షాప్ పికప్ స్లాట్ ఎంచుకోండి లేదా మ్యాప్‌లో మీ డోర్‌స్టెప్ డెలివరీ లొకేషన్ పిన్ చేయండి.'
              : 'Pick a free collection slot at our counter or pin your doorstep delivery location on the map.'}
          </p>
        </div>

        <Card>
          <LocationPicker
            fulfillment={fulfillment}
            onChangeFulfillment={setFulfillment}
            pickupSlot={pickupSlot}
            onChangePickupSlot={setPickupSlot}
            addressForm={addressForm}
            onChangeAddressForm={setAddressForm}
            position={position}
            onChangePosition={setPosition}
            locationConfirmed={locationConfirmed}
            onChangeLocationConfirmed={setLocationConfirmed}
            deliveryZone={deliveryZone}
            onChangeDeliveryZone={setDeliveryZone}
            showSaveButton
            onSaveAddress={handleSave}
          />
        </Card>

        {/* Saved Addresses (only visible when signed in) */}
        <Card>
          <h2 className="font-display font-bold text-lg text-slate-900 mb-3 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-blue-600" />
            {lang === 'te' ? 'సేవ్ చేసిన చిరునామాలు' : 'Saved Addresses'} ({user ? addresses.length : 0})
          </h2>
          {!user ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2">
              <p className="text-sm text-slate-600">
                {lang === 'te'
                  ? 'మీ సేవ్ చేసిన చిరునామాలను చూడటానికి మరియు నిర్వహించడానికి దయచేసి సైన్ ఇన్ చేయండి.'
                  : 'Sign in or create an account to save and manage your delivery addresses.'}
              </p>
              <Link to="/account?next=/location" className="shrink-0">
                <Button size="sm">
                  {lang === 'te' ? 'సైన్ ఇన్ / సైన్ అప్' : 'Sign In / Sign Up'}
                </Button>
              </Link>
            </div>
          ) : addresses.length === 0 ? (
            <p className="text-sm text-slate-500">
              {lang === 'te'
                ? 'ఇంకా చిరునామాలు సేవ్ చేయలేదు. పైన ఉన్న మ్యాప్‌తో మీ మొదటి చిరునామా జోడించండి.'
                : 'No saved addresses yet. Pin a location above and click Save Address.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex items-start justify-between gap-3 text-xs sm:text-sm"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {addr.house_number}, {addr.village}
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      {addr.district}
                      {addr.state ? `, ${addr.state}` : ''}
                      {addr.pin_code ? ` - ${addr.pin_code}` : ''}
                    </p>
                    {addr.landmark && <p className="text-xs text-slate-500 mt-0.5">{addr.landmark}</p>}
                    {typeof addr.latitude === 'number' && typeof addr.longitude === 'number' && (
                      <p className="text-[10px] font-mono text-blue-700 mt-1">
                        {addr.latitude.toFixed(4)}, {addr.longitude.toFixed(4)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteAddress(addr.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    aria-label="Delete address"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </PageTransition>
  )
}
