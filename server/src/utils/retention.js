import { env } from '../config/env.js'
import { getSupabaseAdmin } from '../config/supabase.js'

/**
 * Deletes documents past their configured `expires_at` retention period
 * from private Supabase Storage AND `public.print_files`.
 */
export async function purgeExpiredDocuments() {
  const supabase = getSupabaseAdmin()
  if (!supabase) return { skipped: true, deleted: 0 }

  const nowIso = new Date().toISOString()
  const { data: expired, error } = await supabase
    .from('print_files')
    .select('id, storage_path')
    .lt('expires_at', nowIso)
    .limit(100)

  if (error || !expired?.length) {
    return { skipped: false, deleted: 0 }
  }

  const paths = expired.map((row) => row.storage_path).filter(Boolean)
  if (paths.length > 0) {
    await supabase.storage.from(env.storageBucket).remove(paths)
  }

  const ids = expired.map((row) => row.id)
  const { error: deleteErr } = await supabase.from('print_files').delete().in('id', ids)
  if (deleteErr) {
    return { skipped: false, deleted: 0, error: deleteErr.message }
  }

  return { skipped: false, deleted: ids.length }
}
