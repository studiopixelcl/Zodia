import { checkAdminSession } from '../../../../lib/admin-auth';
import { getDB, getR2Bucket } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { logAdminAction } from '../../../../lib/admin-audit';

export const runtime = 'edge';

function extractR2Key(url) {
  if (!url || typeof url !== 'string') return null;
  if (url.includes('/api/media/')) {
    const idx = url.indexOf('/api/media/');
    return url.slice(idx + '/api/media/'.length).split('?')[0] || null;
  }
  return null;
}

/**
 * GET /api/admin/maintenance - Bitácora de auditoría, historial de broadcasts y conteo de basura D1/R2
 */
export async function GET(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  const db = await getDB();
  if (!db) {
    return new Response(JSON.stringify({
      auditLogs: [],
      broadcastLogs: [],
      expiredStoriesCount: 0,
      oldReadNotificationsCount: 0
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  try {
    await ensureDatabaseSchema(db);
    const [auditRes, broadcastRes, expStoriesRes, oldNotifsRes] = await Promise.all([
      db.prepare(`SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 40`).all().catch(() => ({ results: [] })),
      db.prepare(`SELECT * FROM admin_broadcast_logs ORDER BY created_at DESC LIMIT 25`).all().catch(() => ({ results: [] })),
      db.prepare(`SELECT COUNT(*) AS count FROM astral_stories WHERE expires_at <= CURRENT_TIMESTAMP`).first().catch(() => ({ count: 0 })),
      db.prepare(`SELECT COUNT(*) AS count FROM notifications WHERE (COALESCE(is_read, 0) = 1 OR COALESCE(read, 0) = 1) AND created_at < datetime('now', '-30 days')`).first().catch(() => ({ count: 0 })),
    ]);

    return new Response(JSON.stringify({
      auditLogs: auditRes?.results || [],
      broadcastLogs: broadcastRes?.results || [],
      expiredStoriesCount: Number(expStoriesRes?.count || 0),
      oldReadNotificationsCount: Number(oldNotifsRes?.count || 0)
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}

/**
 * POST /api/admin/maintenance - Ejecutar limpieza de historias expiradas o notificaciones antiguas
 */
export async function POST(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  try {
    const { action } = await request.json();
    const db = await getDB();
    if (!db) {
      return new Response(JSON.stringify({ success: true, cleaned: 0 }), { status: 200 });
    }

    await ensureDatabaseSchema(db);

    if (action === 'purge_expired_stories') {
      const bucket = await getR2Bucket();
      const rows = await db.prepare(
        `SELECT id, media_url FROM astral_stories WHERE expires_at <= CURRENT_TIMESTAMP LIMIT 200`
      ).all().catch(() => ({ results: [] }));
      const list = rows?.results || [];

      if (bucket) {
        for (const s of list) {
          const key = extractR2Key(s.media_url);
          if (key) await bucket.delete(key).catch(() => {});
        }
      }
      await db.prepare(`DELETE FROM astral_stories WHERE expires_at <= CURRENT_TIMESTAMP`).run();
      await logAdminAction(db, {
        action: 'purge_expired_stories',
        targetType: 'story',
        details: `Se purgaron ${list.length} historias expiradas (+ archivos R2)`
      });
      return new Response(JSON.stringify({ success: true, cleaned: list.length }), { status: 200 });
    }

    if (action === 'purge_old_notifications') {
      const countRow = await db.prepare(
        `SELECT COUNT(*) AS count FROM notifications WHERE (COALESCE(is_read, 0) = 1 OR COALESCE(read, 0) = 1) AND created_at < datetime('now', '-30 days')`
      ).first().catch(() => ({ count: 0 }));
      const cleaned = Number(countRow?.count || 0);
      await db.prepare(
        `DELETE FROM notifications WHERE (COALESCE(is_read, 0) = 1 OR COALESCE(read, 0) = 1) AND created_at < datetime('now', '-30 days')`
      ).run();
      await logAdminAction(db, {
        action: 'purge_old_notifications',
        targetType: 'notification',
        details: `Se limpiaron ${cleaned} notificaciones leídas (> 30 días)`
      });
      return new Response(JSON.stringify({ success: true, cleaned }), { status: 200 });
    }

    return new Response(JSON.stringify({ error: 'Acción inválida' }), { status: 400 });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
