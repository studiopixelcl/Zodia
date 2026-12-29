import { checkAdminSession } from '../../../../lib/admin-auth';
import { getDB } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { logAdminAction } from '../../../../lib/admin-audit';

export const runtime = 'edge';

/**
 * GET /api/admin/reports - Bandeja de reportes de usuarios
 */
export async function GET(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  const db = await getDB();
  if (!db) {
    return new Response(JSON.stringify({ reports: [], pendingCount: 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    await ensureDatabaseSchema(db);
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || '';

    let query = `
      SELECT
        r.*,
        COALESCE(NULLIF(u1.nombre_actual, ''), NULLIF(u1.name, ''), r.reporter_id) AS reporter_name,
        COALESCE(NULLIF(u2.nombre_actual, ''), NULLIF(u2.name, ''), r.target_user_id) AS target_user_name
      FROM user_reports r
      LEFT JOIN users u1 ON u1.id = r.reporter_id
      LEFT JOIN users u2 ON u2.id = r.target_user_id
    `;
    const binds = [];
    if (status === 'pending' || status === 'resolved' || status === 'dismissed') {
      query += ` WHERE r.status = ?`;
      binds.push(status);
    }
    query += ` ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC LIMIT 100`;

    const [rowsRes, pendingRes] = await Promise.all([
      binds.length > 0 ? db.prepare(query).bind(...binds).all() : db.prepare(query).all(),
      db.prepare(`SELECT COUNT(*) AS count FROM user_reports WHERE status = 'pending'`).first().catch(() => ({ count: 0 }))
    ]);

    return new Response(JSON.stringify({
      reports: rowsRes?.results || [],
      pendingCount: Number(pendingRes?.count || 0)
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}

/**
 * POST /api/admin/reports - Resolver, descartar o sancionar usuario reportado
 */
export async function POST(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  try {
    const { reportId, action } = await request.json();
    if (!reportId || !action) {
      return new Response(JSON.stringify({ error: 'reportId y action requeridos' }), { status: 400 });
    }

    const db = await getDB();
    if (!db) return new Response(JSON.stringify({ success: true }), { status: 200 });

    await ensureDatabaseSchema(db);
    const report = await db.prepare(`SELECT * FROM user_reports WHERE id = ?`).bind(reportId).first();
    if (!report) {
      return new Response(JSON.stringify({ error: 'Reporte no encontrado' }), { status: 404 });
    }

    if (action === 'resolve') {
      await db.prepare(`UPDATE user_reports SET status = 'resolved' WHERE id = ?`).bind(reportId).run();
      await logAdminAction(db, { action: 'report_resolved', targetType: 'report', targetId: reportId, details: `Resuelto: ${report.reason}` });
    } else if (action === 'dismiss') {
      await db.prepare(`UPDATE user_reports SET status = 'dismissed' WHERE id = ?`).bind(reportId).run();
      await logAdminAction(db, { action: 'report_dismissed', targetType: 'report', targetId: reportId, details: `Descartado: ${report.reason}` });
    } else if (action === 'ban_user' && report.target_user_id) {
      await db.batch([
        db.prepare(`UPDATE users SET status = 'banned', ban_reason = ? WHERE id = ?`).bind(`Reporte: ${report.reason}`, report.target_user_id),
        db.prepare(`UPDATE user_reports SET status = 'resolved' WHERE id = ?`).bind(reportId)
      ]);
      await logAdminAction(db, { action: 'report_ban_user', targetType: 'user', targetId: report.target_user_id, details: `Sancionado desde reporte #${reportId}: ${report.reason}` });
    } else {
      return new Response(JSON.stringify({ error: 'Acción inválida' }), { status: 400 });
    }

    return new Response(JSON.stringify({ success: true }), { status: 200 });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
