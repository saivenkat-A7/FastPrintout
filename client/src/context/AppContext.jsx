import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  addressesApi,
  adminApi,
  authApi,
  checkBackendHealth,
  clearPricingConfig,
  createOrderRecord,
  getStoredSession,
  loadAddressesLocal,
  loadAdminSession,
  loadOrders,
  loadPricingConfig,
  loadUser,
  normalizeDbOrder,
  ordersApi,
  pricingApi,
  saveAddressesLocal,
  saveAdminSession,
  savePricingConfig,
  saveStoredSession,
  saveUser,
  shopApi,
  updateOrderStatusRecord,
} from '../services/api'
import { DEFAULT_SHOP_LOCATION } from '../utils/geocoding'

const AppContext = createContext(null)

function mapUserProfile(u) {
  if (!u) return null
  return {
    id: u.id || null,
    name: u.full_name || u.name || 'FastPrintout Customer',
    email: u.email || '',
    phone: u.phone || '',
    preferred_language: u.preferred_language || 'en',
    role: u.role || 'customer',
  }
}

export function AppProvider({ children }) {
  const [backendLive, setBackendLive] = useState(false)
  const [backendChecked, setBackendChecked] = useState(false)
  const [orders, setOrders] = useState(() => loadOrders())
  const [addresses, setAddresses] = useState(() => loadAddressesLocal())
  const [user, setUser] = useState(() => loadUser())
  const [isAdmin, setIsAdmin] = useState(() => loadAdminSession())
  const [loginPortal, setLoginPortal] = useState(() => {
    try {
      return localStorage.getItem('fp_login_portal') || null
    } catch {
      return null
    }
  })

  const setPortal = useCallback((portal) => {
    setLoginPortal(portal)
    try {
      if (portal) localStorage.setItem('fp_login_portal', portal)
      else localStorage.removeItem('fp_login_portal')
    } catch {
      // ignore
    }
  }, [])
  const [pricingConfig, setPricingConfig] = useState(() => loadPricingConfig())
  const [shopSettings, setShopSettings] = useState(DEFAULT_SHOP_LOCATION)
  const [adminAnalytics, setAdminAnalytics] = useState(null)
  const [chatOpen, setChatOpen] = useState(false)
  const [toasts, setToasts] = useState([])
  const [printPreset, setPrintPreset] = useState(null)

  const addToast = useCallback((message, type = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 3800)
  }, [])

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  // Probe Express + Supabase backend on startup & restore authenticated session
  useEffect(() => {
    let active = true
    ;(async () => {
      const health = await checkBackendHealth()
      if (!active) return
      const live = health.reachable && health.supabaseConfigured
      setBackendLive(live)
      setBackendChecked(true)

      if (health.reachable) {
        shopApi
          .get()
          .then((res) => {
            if (active && res?.shop) setShopSettings(res.shop)
          })
          .catch(() => {})

        pricingApi
          .get()
          .then((res) => {
            if (active && res?.pricing) {
              setPricingConfig((prev) => ({
                ...prev,
                ...res.pricing,
                currencySymbol: '₹',
              }))
            }
          })
          .catch(() => {})
      }

      if (live && getStoredSession()?.access_token) {
        try {
          const me = await authApi.me()
          if (!active) return
          const mapped = mapUserProfile(me.user)
          setUser(mapped)
          saveUser(mapped)
          setIsAdmin(mapped.role === 'admin')
          saveAdminSession(mapped.role === 'admin')

          const [mine, addrs] = await Promise.all([
            ordersApi.listMine().catch(() => ({ orders: [] })),
            addressesApi.list().catch(() => ({ addresses: [] })),
          ])
          if (!active) return
          setOrders((mine.orders || []).map(normalizeDbOrder))
          setAddresses(addrs.addresses || [])
        } catch {
          saveStoredSession(null)
          saveUser(null)
          setUser(null)
          setIsAdmin(false)
          saveAdminSession(false)
        }
      }
    })()

    return () => {
      active = false
    }
  }, [])

  const refreshCustomerData = useCallback(async () => {
    if (!backendLive || !getStoredSession()?.access_token) return
    const [mine, addrs] = await Promise.all([
      ordersApi.listMine().catch(() => ({ orders: [] })),
      addressesApi.list().catch(() => ({ addresses: [] })),
    ])
    setOrders((mine.orders || []).map(normalizeDbOrder))
    setAddresses(addrs.addresses || [])
  }, [backendLive])

  const refreshAdminOrders = useCallback(
    async (status = 'all') => {
      if (!backendLive) return orders
      const [ordRes, anaRes] = await Promise.all([
        adminApi.listOrders(status),
        adminApi.analytics().catch(() => ({ analytics: null })),
      ])
      const normalized = (ordRes.orders || []).map(normalizeDbOrder)
      setOrders(normalized)
      if (anaRes?.analytics) setAdminAnalytics(anaRes.analytics)
      return normalized
    },
    [backendLive, orders]
  )

  const placeOrder = useCallback(
    async (payload, { serverPayload, idempotencyKey } = {}) => {
      if (!user) {
        throw new Error('Please sign in or create an account to place an order.')
      }
      if (backendLive && serverPayload) {
        const res = await ordersApi.create(serverPayload, idempotencyKey)
        const normalized = normalizeDbOrder(res.order)
        setOrders((prev) => [normalized, ...prev.filter((o) => o.id !== normalized.id)])
        return normalized
      }
      const record = createOrderRecord({
        ...payload,
        customerEmail: payload.customerEmail || user?.email || '',
      })
      setOrders((prev) => [record, ...prev])
      return record
    },
    [backendLive, user]
  )

  const cancelOrder = useCallback(
    async (order) => {
      if (backendLive && order?.dbId) {
        const res = await ordersApi.cancel(order.dbId)
        const updated = normalizeDbOrder(res.order)
        setOrders((prev) => prev.map((o) => (o.dbId === order.dbId ? updated : o)))
        return updated
      }
      const next = updateOrderStatusRecord(order.id, 'cancelled')
      setOrders(next)
      return next.find((o) => o.id === order.id)
    },
    [backendLive]
  )

  const updateOrderStatus = useCallback(
    async (order, newStatus) => {
      const orderId = typeof order === 'string' ? order : order.id
      if (backendLive && order?.dbId) {
        const res = await adminApi.updateOrderStatus(order.dbId, newStatus)
        const updated = normalizeDbOrder(res.order)
        setOrders((prev) => prev.map((o) => (o.dbId === order.dbId ? updated : o)))
        return updated
      }
      const next = updateOrderStatusRecord(orderId, newStatus)
      setOrders(next)
      return next
    },
    [backendLive]
  )

  const updatePricingConfig = useCallback(
    async (nextConfig) => {
      if (backendLive && isAdmin) {
        const res = await pricingApi.update(nextConfig)
        const saved = { ...res.pricing, currencySymbol: '₹' }
        setPricingConfig(saved)
        return saved
      }
      const saved = savePricingConfig(nextConfig)
      setPricingConfig(saved)
      return saved
    },
    [backendLive, isAdmin]
  )

  const resetPricingConfig = useCallback(async () => {
    const defaults = clearPricingConfig()
    if (backendLive && isAdmin) {
      const res = await pricingApi.update(defaults)
      const saved = { ...res.pricing, currencySymbol: '₹' }
      setPricingConfig(saved)
      return saved
    }
    setPricingConfig(defaults)
    return defaults
  }, [backendLive, isAdmin])

  const registerAccount = useCallback(
    async ({ name, email, phone, password, preferredLanguage = 'en' }) => {
      if (backendLive) {
        const res = await authApi.register({
          fullName: name,
          email,
          phone,
          password,
          preferredLanguage,
        })
        if (res.session) {
          saveStoredSession(res.session)
          const mapped = mapUserProfile(res.user)
          setUser(mapped)
          saveUser(mapped)
          await refreshCustomerData()
        }
        return { user: mapUserProfile(res.user), needsEmailVerification: res.needsEmailVerification }
      }
      const safeUser = mapUserProfile({ name, email, phone, preferred_language: preferredLanguage, role: 'customer' })
      setUser(safeUser)
      saveUser(safeUser)
      return { user: safeUser, needsEmailVerification: false }
    },
    [backendLive, refreshCustomerData]
  )

  const signIn = useCallback(
    async ({ name, email, phone, password }) => {
      if (backendLive) {
        const res = await authApi.login({ email, password })
        saveStoredSession(res.session)
        const mapped = mapUserProfile(res.user)
        setUser(mapped)
        saveUser(mapped)
        const adminFlag = mapped.role === 'admin'
        setIsAdmin(adminFlag)
        saveAdminSession(adminFlag)
        setPortal('customer')
        await refreshCustomerData()
        return mapped
      }
      const safeUser = mapUserProfile({ name: name || email?.split('@')[0], email, phone, role: 'customer' })
      setUser(safeUser)
      saveUser(safeUser)
      setPortal('customer')
      return safeUser
    },
    [backendLive, refreshCustomerData, setPortal]
  )

  const updateProfile = useCallback(
    async ({ name, phone, preferredLanguage }) => {
      if (backendLive) {
        const res = await authApi.updateProfile({ fullName: name, phone, preferredLanguage })
        const mapped = mapUserProfile(res.user)
        setUser(mapped)
        saveUser(mapped)
        return mapped
      }
      const updated = { ...user, name, phone, preferred_language: preferredLanguage || user?.preferred_language || 'en' }
      setUser(updated)
      saveUser(updated)
      return updated
    },
    [backendLive, user]
  )

  const requestPasswordReset = useCallback(
    async (email) => {
      if (backendLive) {
        return authApi.forgotPassword(email)
      }
      return { ok: true, preview: true }
    },
    [backendLive]
  )

  const signOut = useCallback(async () => {
    if (backendLive) {
      await authApi.logout().catch(() => {})
    }
    saveStoredSession(null)
    setUser(null)
    saveUser(null)
    setIsAdmin(false)
    saveAdminSession(false)
    setPortal(null)
    if (backendLive) {
      setOrders([])
      setAddresses([])
    }
  }, [backendLive, setPortal])

  const saveAddress = useCallback(
    async (payload, existingId = null) => {
      if (!user) {
        throw new Error('Please sign in or create an account to save an address.')
      }
      if (backendLive) {
        const res = existingId
          ? await addressesApi.update(existingId, payload)
          : await addressesApi.create(payload)
        const row = res.address
        setAddresses((prev) =>
          existingId ? prev.map((a) => (a.id === existingId ? row : a)) : [row, ...prev]
        )
        return row
      }
      const row = {
        id: existingId || `addr-${Date.now()}`,
        customer_name: payload.customerName || '',
        phone: payload.phone || '',
        house_number: payload.houseNumber,
        village: payload.village,
        district: payload.district,
        state: payload.state || 'Andhra Pradesh',
        pin_code: payload.pinCode || '',
        landmark: payload.landmark || '',
        delivery_instructions: payload.deliveryInstructions || '',
        latitude: payload.latitude ?? null,
        longitude: payload.longitude ?? null,
        created_at: new Date().toISOString(),
      }
      setAddresses((prev) => {
        const next = existingId ? prev.map((a) => (a.id === existingId ? row : a)) : [row, ...prev]
        saveAddressesLocal(next)
        return next
      })
      return row
    },
    [backendLive, user]
  )

  const deleteAddress = useCallback(
    async (id) => {
      if (!user) {
        throw new Error('Please sign in or create an account to manage addresses.')
      }
      if (backendLive) {
        await addressesApi.remove(id)
        setAddresses((prev) => prev.filter((a) => a.id !== id))
        return
      }
      setAddresses((prev) => {
        const next = prev.filter((a) => a.id !== id)
        saveAddressesLocal(next)
        return next
      })
    },
    [backendLive, user]
  )

  const adminLogin = useCallback(
    async ({ email, password }) => {
      if (!backendLive) {
        throw new Error('Configure Supabase in server/.env to enable secure administrator login.')
      }
      if (!email || !password) return false
      const mapped = await signIn({ email, password })
      if (!['admin', 'delivery'].includes(mapped.role)) {
        await signOut()
        return false
      }
      setIsAdmin(true)
      saveAdminSession(true)
      setPortal('admin')
      return true
    },
    [backendLive, signIn, signOut, setPortal]
  )

  const adminLogout = useCallback(() => {
    signOut()
  }, [signOut])

  const value = useMemo(
    () => ({
      backendLive,
      backendChecked,
      orders,
      addresses,
      user,
      isAdmin,
      loginPortal,
      adminAnalytics,
      pricingConfig,
      shopSettings,
      updatePricingConfig,
      resetPricingConfig,
      chatOpen,
      setChatOpen,
      toasts,
      addToast,
      dismissToast,
      placeOrder,
      cancelOrder,
      updateOrderStatus,
      registerAccount,
      signIn,
      signOut,
      updateProfile,
      requestPasswordReset,
      saveAddress,
      deleteAddress,
      refreshCustomerData,
      refreshAdminOrders,
      adminLogin,
      adminLogout,
      printPreset,
      setPrintPreset,
    }),
    [
      backendLive,
      backendChecked,
      orders,
      addresses,
      user,
      isAdmin,
      loginPortal,
      adminAnalytics,
      pricingConfig,
      shopSettings,
      updatePricingConfig,
      resetPricingConfig,
      chatOpen,
      toasts,
      addToast,
      dismissToast,
      placeOrder,
      cancelOrder,
      updateOrderStatus,
      registerAccount,
      signIn,
      signOut,
      updateProfile,
      requestPasswordReset,
      saveAddress,
      deleteAddress,
      refreshCustomerData,
      refreshAdminOrders,
      adminLogin,
      adminLogout,
      printPreset,
    ]
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
