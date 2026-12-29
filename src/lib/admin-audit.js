/**
 * Utilidad segura para registrar acciones sensibles en admin_audit_logs (D1).
 * Nunca interrumpe la acción principal si falla el log.
 */
export async function logAdminAction(db, { action, targetType = null, targetId = null, details = '' }) {
  if (!db || !action) return;
  try {
    await db.prepare(`
      INSERT INTO admin_audit_logs (action, target_type, target_id, details)
      VALUES (?, ?, ?, ?)
    `).bind(
      String(action),
      targetType ? String(targetType) : null,
      targetId ? String(targetId) : null,
      String(details || '').slice(0, 500)
    ).run();
  } catch {
    // Non-blocking audit logging
  }
}
