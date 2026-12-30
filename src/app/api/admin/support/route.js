import { checkAdminSession } from '../../../../lib/admin-auth';
import { getDB } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { logAdminAction } from '../../../../lib/admin-audit';
import { sanitizePlainText } from '../../../../lib/security';
import { sendNotification } from '../../../../lib/push-notifications';

export const runtime = 'edge';

const ALLOWED_STATUSES = new Set(['open', 'in_progress', 'resolved']);

export async function GET(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  const db = await getDB();
  if (!db) {
    return new Response(JSON.stringify({ tickets: [], openCount: 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    await ensureDatabaseSchema(db);
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || '';

    let query = `
      SELECT t.*, COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.name, ''), t.email, t.user_id) AS user_name
      FROM support_tickets t
      LEFT JOIN users u ON u.id = t.user_id
    `;
    const binds = [];
    if (ALLOWED_STATUSES.has(status)) {
      query += ` WHERE t.status = ?`;
      binds.push(status);
    }
    query += ` ORDER BY CASE WHEN t.status = 'open' THEN 0 WHEN t.status = 'in_progress' THEN 1 ELSE 2 END, t.created_at DESC LIMIT 100`;

    const [rowsRes, countRes] = await Promise.all([
      binds.length > 0 ? db.prepare(query).bind(...binds).all() : db.prepare(query).all(),
      db.prepare(`SELECT COUNT(*) AS count FROM support_tickets WHERE status IN ('open', 'in_progress')`).first().catch(() => ({ count: 0 }))
    ]);

    return new Response(JSON.stringify({
      tickets: rowsRes?.results || [],
      openCount: Number(countRes?.count || 0)
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}

export async function POST(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  try {
    const { ticketId, status = 'resolved', adminReply = '' } = await request.json();
    if (!ticketId || !ALLOWED_STATUSES.has(status)) {
      return new Response(JSON.stringify({ error: 'Datos inválidos' }), { status: 400 });
    }

    const db = await getDB();
    if (!db) return new Response(JSON.stringify({ success: true }), { status: 200 });

    await ensureDatabaseSchema(db);
    const ticket = await db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).bind(ticketId).first();
    if (!ticket) return new Response(JSON.stringify({ error: 'Ticket no encontrado' }), { status: 404 });

    const cleanReply = sanitizePlainText(adminReply, 1000);
    await db.prepare(`
      UPDATE support_tickets
      SET status = ?, admin_reply = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(status, cleanReply || ticket.admin_reply || '', ticketId).run();

    await logAdminAction(db, {
      action: 'support_ticket_updated',
      targetType: 'support_ticket',
      targetId: ticketId,
      details: `Estado: ${status}${cleanReply ? ' (con respuesta)' : ''}`
    });

    if (ticket.user_id && cleanReply) {
      await sendNotification({
        db,
        userId: ticket.user_id,
        title: 'Respuesta de Soporte Zodia',
        body: cleanReply.slice(0, 90),
        url: '/zodia/dashboard?tab=espejo',
        type: 'system'
      }).catch(() => {});
    }

    return new Response(JSON.stringify({ success: true }), { status: 200 });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
