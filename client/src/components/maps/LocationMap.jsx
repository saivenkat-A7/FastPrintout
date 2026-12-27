import L from 'leaflet'
import { useEffect, useRef } from 'react'

function createPinIcon(color = '#2563eb', label = '') {
  return L.divIcon({
    className: 'qp-custom-marker',
    html: `<div style="position:relative;width:36px;height:44px;display:flex;align-items:flex-start;justify-content:center;">
      <svg width="36" height="44" viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 6px 10px rgba(15,23,42,0.28));">
        <path d="M18 0C8.059 0 0 8.059 0 18C0 30.8 18 44 18 44C18 44 36 30.8 36 18C36 8.059 27.941 0 18 0Z" fill="${color}"/>
        <circle cx="18" cy="17.5" r="8.5" fill="white"/>
        ${label ? `<text x="18" y="21" text-anchor="middle" font-size="9" font-weight="800" fill="${color}" font-family="Inter,sans-serif">${label}</text>` : `<circle cx="18" cy="17.5" r="4" fill="${color}"/>`}
      </svg>
    </div>`,
    iconSize: [36, 44],
    iconAnchor: [18, 44],
    popupAnchor: [0, -40],
  })
}

const CUSTOMER_ICON = createPinIcon('#2563EB')
const SHOP_ICON = createPinIcon('#0F172A', 'Fp')

export function LocationMap({
  mode = 'delivery',
  shopLocation,
  selectedPosition,
  onPositionChange,
  heightClass = 'h-[300px] sm:h-[360px]',
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const shopMarkerRef = useRef(null)
  const customerMarkerRef = useRef(null)
  const onChangeRef = useRef(onPositionChange)

  useEffect(() => {
    onChangeRef.current = onPositionChange
  }, [onPositionChange])

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const initialLat =
      mode === 'pickup' ? shopLocation.latitude : (selectedPosition?.lat ?? shopLocation.latitude)
    const initialLng =
      mode === 'pickup' ? shopLocation.longitude : (selectedPosition?.lng ?? shopLocation.longitude)

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom: 14,
      zoomControl: true,
      scrollWheelZoom: false,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map)

    const popupEl = document.createElement('div')
    const titleEl = document.createElement('strong')
    titleEl.textContent = String(shopLocation.shop_name || 'FastPrintout')
    const addrEl = document.createElement('div')
    addrEl.textContent = String(shopLocation.shop_address || '')
    popupEl.appendChild(titleEl)
    popupEl.appendChild(addrEl)

    const shopMarker = L.marker([shopLocation.latitude, shopLocation.longitude], {
      icon: SHOP_ICON,
      draggable: false,
    })
      .addTo(map)
      .bindPopup(popupEl)

    const customerMarker = L.marker([initialLat, initialLng], {
      icon: CUSTOMER_ICON,
      draggable: mode === 'delivery',
    })

    if (mode === 'delivery') {
      customerMarker.addTo(map)
    }

    customerMarker.on('dragend', () => {
      const pos = customerMarker.getLatLng()
      onChangeRef.current?.({ lat: pos.lat, lng: pos.lng }, true)
    })

    map.on('click', (ev) => {
      if (map._qpMode !== 'delivery') return
      const { lat, lng } = ev.latlng
      customerMarker.setLatLng([lat, lng])
      onChangeRef.current?.({ lat, lng }, true)
    })

    map._qpMode = mode
    mapRef.current = map
    shopMarkerRef.current = shopMarker
    customerMarkerRef.current = customerMarker

    // Fix sizing inside animated/tab containers
    const timer = setTimeout(() => map.invalidateSize(), 220)

    return () => {
      clearTimeout(timer)
      map.remove()
      mapRef.current = null
      shopMarkerRef.current = null
      customerMarkerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sync mode changes (pickup vs delivery)
  useEffect(() => {
    const map = mapRef.current
    const customerMarker = customerMarkerRef.current
    if (!map || !customerMarker) return

    map._qpMode = mode
    if (mode === 'pickup') {
      if (map.hasLayer(customerMarker)) map.removeLayer(customerMarker)
      map.flyTo([shopLocation.latitude, shopLocation.longitude], 15, { duration: 0.6 })
      shopMarkerRef.current?.openPopup()
    } else {
      if (!map.hasLayer(customerMarker)) customerMarker.addTo(map)
      customerMarker.dragging?.enable()
      const lat = selectedPosition?.lat ?? shopLocation.latitude
      const lng = selectedPosition?.lng ?? shopLocation.longitude
      customerMarker.setLatLng([lat, lng])
      map.flyTo([lat, lng], Math.max(map.getZoom(), 14), { duration: 0.5 })
    }
    setTimeout(() => map.invalidateSize(), 180)
  }, [mode, shopLocation.latitude, shopLocation.longitude, selectedPosition?.lat, selectedPosition?.lng])

  // Update shop marker coordinates if shop config updates
  useEffect(() => {
    shopMarkerRef.current?.setLatLng([shopLocation.latitude, shopLocation.longitude])
  }, [shopLocation.latitude, shopLocation.longitude])

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-xs z-0">
      <div ref={containerRef} className={`w-full ${heightClass} bg-slate-100`} />
    </div>
  )
}
