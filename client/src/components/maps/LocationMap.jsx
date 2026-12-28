import L from 'leaflet'
import { useEffect, useRef } from 'react'

const FALLBACK_LAT = 17.349
const FALLBACK_LNG = 82.556

function safeCoord(value, fallback) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

function isContainerVisible(el) {
  return Boolean(el && el.offsetWidth > 0 && el.offsetHeight > 0)
}

function createPinIcon(color = '#2563EB', label = '') {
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
  const targetRef = useRef({ lat: FALLBACK_LAT, lng: FALLBACK_LNG, mode })

  const shopLat = safeCoord(shopLocation?.latitude, FALLBACK_LAT)
  const shopLng = safeCoord(shopLocation?.longitude, FALLBACK_LNG)
  const targetLat = mode === 'pickup' ? shopLat : safeCoord(selectedPosition?.lat, shopLat)
  const targetLng = mode === 'pickup' ? shopLng : safeCoord(selectedPosition?.lng, shopLng)

  useEffect(() => {
    onChangeRef.current = onPositionChange
  }, [onPositionChange])

  useEffect(() => {
    targetRef.current = { lat: targetLat, lng: targetLng, mode }
  }, [targetLat, targetLng, mode])

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current
    if (!el || mapRef.current) return

    const map = L.map(el, {
      center: [targetLat, targetLng],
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
    titleEl.textContent = String(shopLocation?.shop_name || 'FastPrintout')
    const addrEl = document.createElement('div')
    addrEl.textContent = String(shopLocation?.shop_address || '')
    popupEl.appendChild(titleEl)
    popupEl.appendChild(addrEl)

    const shopMarker = L.marker([shopLat, shopLng], {
      icon: SHOP_ICON,
      draggable: false,
    })
      .addTo(map)
      .bindPopup(popupEl)

    const customerMarker = L.marker([targetLat, targetLng], {
      icon: CUSTOMER_ICON,
      draggable: mode === 'delivery',
    })

    if (mode === 'delivery') {
      customerMarker.addTo(map)
    }

    customerMarker.on('dragend', () => {
      const pos = customerMarker.getLatLng()
      if (Number.isFinite(pos?.lat) && Number.isFinite(pos?.lng)) {
        onChangeRef.current?.({ lat: pos.lat, lng: pos.lng }, true)
      }
    })

    map.on('click', (ev) => {
      if (map._qpMode !== 'delivery') return
      const { lat, lng } = ev.latlng || {}
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
      customerMarker.setLatLng([lat, lng])
      onChangeRef.current?.({ lat, lng }, true)
    })

    map._qpMode = mode
    mapRef.current = map
    shopMarkerRef.current = shopMarker
    customerMarkerRef.current = customerMarker

    // Safely refresh size whenever container becomes visible (e.g. mobile Step 3 or window resize)
    let resizeObserver = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (!mapRef.current || !isContainerVisible(el)) return
        try {
          mapRef.current.stop()
          mapRef.current.invalidateSize({ animate: false })
          const { lat, lng, mode: currentMode } = targetRef.current
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            mapRef.current.setView([lat, lng], currentMode === 'pickup' ? 15 : 14, {
              animate: false,
            })
            if (currentMode === 'pickup') {
              shopMarkerRef.current?.openPopup()
            }
          }
        } catch {
          // Ignore transient layout measurements while hidden/transitioning
        }
      })
      resizeObserver.observe(el)
    }

    const timer = setTimeout(() => {
      if (mapRef.current && isContainerVisible(el)) {
        mapRef.current.invalidateSize({ animate: false })
      }
    }, 220)

    return () => {
      clearTimeout(timer)
      resizeObserver?.disconnect()
      map.stop()
      map.remove()
      mapRef.current = null
      shopMarkerRef.current = null
      customerMarkerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sync mode & position changes safely (never call flyTo on a hidden 0x0 mobile container!)
  useEffect(() => {
    const map = mapRef.current
    const el = containerRef.current
    const customerMarker = customerMarkerRef.current
    if (!map || !el || !customerMarker) return

    map._qpMode = mode
    if (mode === 'pickup') {
      if (map.hasLayer(customerMarker)) map.removeLayer(customerMarker)
    } else {
      if (!map.hasLayer(customerMarker)) customerMarker.addTo(map)
      customerMarker.dragging?.enable()
      customerMarker.setLatLng([targetLat, targetLng])
    }

    if (!isContainerVisible(el)) {
      // Container is hidden (e.g. mobile Step 1/2). Queue view state without triggering Leaflet NaN math.
      map.stop()
      return
    }

    const timer = setTimeout(() => {
      if (!mapRef.current || !isContainerVisible(el)) return
      try {
        mapRef.current.invalidateSize({ animate: false })
        const desiredZoom = mode === 'pickup' ? 15 : Math.max(mapRef.current.getZoom() || 14, 14)
        mapRef.current.setView([targetLat, targetLng], desiredZoom, { animate: false })
        if (mode === 'pickup') {
          shopMarkerRef.current?.openPopup()
        }
      } catch {
        // Ignore transient transitions
      }
    }, 80)

    return () => clearTimeout(timer)
  }, [mode, targetLat, targetLng])

  // Update shop marker coordinates if shop config updates
  useEffect(() => {
    if (shopMarkerRef.current) {
      shopMarkerRef.current.setLatLng([shopLat, shopLng])
    }
  }, [shopLat, shopLng])

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-xs z-0">
      <div ref={containerRef} className={`w-full ${heightClass} bg-slate-100`} />
    </div>
  )
}
