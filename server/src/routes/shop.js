import { Router } from 'express'
import { isSupabaseConfigured } from '../config/env.js'
import { getSupabaseAdmin } from '../config/supabase.js'
import { DEFAULT_SHOP_SETTINGS, fetchShopSettings } from '../utils/geo.js'

const router = Router()

router.get('/', async (_req, res) => {
  if (!isSupabaseConfigured()) {
    return res.json({ shop: DEFAULT_SHOP_SETTINGS, source: 'default' })
  }
  const shop = await fetchShopSettings(getSupabaseAdmin())
  return res.json({ shop, source: 'supabase' })
})

export default router
