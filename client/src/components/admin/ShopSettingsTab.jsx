import { Save, Store } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useApp } from '../../context/AppContext'
import { adminApi } from '../../services/api'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

export function ShopSettingsTab() {
  const { addToast } = useApp()
  const [form, setForm] = useState(null)
  const [slotsText, setSlotsText] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    adminApi
      .getShop()
      .then((res) => {
        if (res?.shop) {
          setForm(res.shop)
          setSlotsText((res.shop.pickup_slots || []).join('\n'))
        }
      })
      .catch(() => {})
  }, [])

  if (!form) {
    return (
      <Card className="py-10 text-center text-sm text-slate-500">Loading shop settings…</Card>
    )
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const pickup_slots = slotsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
      const res = await adminApi.updateShop({
        shop_name: form.shop_name,
        shop_address: form.shop_address,
        hours: form.hours,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        max_delivery_km: Number(form.max_delivery_km),
        delivery_enabled: Boolean(form.delivery_enabled),
        cod_enabled: form.cod_enabled !== false,
        pay_at_shop_enabled: form.pay_at_shop_enabled !== false,
        estimated_prep_minutes: Number(form.estimated_prep_minutes) || 25,
        retention_hours: Number(form.retention_hours) || 72,
        pickup_slots,
      })
      setForm(res.shop)
      addToast('Shop & delivery settings saved.')
    } catch (err) {
      addToast(err?.message || 'Could not save shop settings.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <div className="flex items-center gap-2.5 mb-5">
        <span className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
          <Store className="w-4 h-4" />
        </span>
        <div>
          <h2 className="font-display font-bold text-lg text-slate-900">
            Shop Pickup, Delivery & Retention Settings
          </h2>
          <p className="text-xs text-slate-500">
            Saved directly in Supabase `shop_settings` and reflected live on the customer map.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Shop Name</label>
            <input
              required
              value={form.shop_name}
              onChange={(e) => setForm({ ...form, shop_name: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Opening Hours</label>
            <input
              required
              value={form.hours}
              onChange={(e) => setForm({ ...form, hours: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Shop Address</label>
          <input
            required
            value={form.shop_address}
            onChange={(e) => setForm({ ...form, shop_address: e.target.value })}
            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Latitude</label>
            <input
              type="number"
              step="any"
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Longitude</label>
            <input
              type="number"
              step="any"
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Max Delivery (km)</label>
            <input
              type="number"
              min="1"
              max="100"
              value={form.max_delivery_km}
              onChange={(e) => setForm({ ...form, max_delivery_km: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Retention (hours)</label>
            <input
              type="number"
              min="1"
              max="720"
              value={form.retention_hours ?? 72}
              onChange={(e) => setForm({ ...form, retention_hours: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-5">
          <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.delivery_enabled)}
              onChange={(e) => setForm({ ...form, delivery_enabled: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
            <span>Doorstep Delivery Enabled</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.pay_at_shop_enabled !== false}
              onChange={(e) => setForm({ ...form, pay_at_shop_enabled: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
            <span>Pay at Shop Enabled</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.cod_enabled !== false}
              onChange={(e) => setForm({ ...form, cod_enabled: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
            <span>Cash on Delivery Enabled</span>
          </label>
        </div>

        <div className="max-w-xs">
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Estimated Preparation Time (minutes)
          </label>
          <input
            type="number"
            min="5"
            max="480"
            value={form.estimated_prep_minutes ?? 25}
            onChange={(e) => setForm({ ...form, estimated_prep_minutes: e.target.value })}
            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Pickup Collection Slots (one per line)
          </label>
          <textarea
            rows={4}
            value={slotsText}
            onChange={(e) => setSlotsText(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono outline-none focus:border-blue-500"
          />
        </div>

        <Button type="submit" disabled={saving}>
          <Save className="w-4 h-4" />
          {saving ? 'Saving…' : 'Save Shop Settings'}
        </Button>
      </form>
    </Card>
  )
}
