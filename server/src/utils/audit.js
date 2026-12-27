export async function logAdminAction(supabase, adminId, action, targetType, targetId = '', metadata = {}) {
  if (!supabase) return
  try {
    await supabase.from('admin_audit_logs').insert({
      admin_id: adminId || null,
      action,
      target_type: targetType,
      target_id: String(targetId || ''),
      metadata,
    })
  } catch {
    // Audit logging should never break primary request flow
  }
}
