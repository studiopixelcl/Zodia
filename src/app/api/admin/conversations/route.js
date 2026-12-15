import { checkAdminSession } from '../../../../lib/admin-auth';
import { getDB } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { resolveAstralImage } from '../../../../lib/astral-avatar';

export const runtime = 'edge';

/**
 * GET /api/admin/conversations - Lista conversaciones reales o mensajes de un chat específico
 */
export async function GET(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const userA = searchParams.get('userA');
  const userB = searchParams.get('userB');

  const db = await getDB();
  if (!db) {
    try {
      const { devStore } = await import('../../../../lib/dev-store');
      if (userA && userB) {
        const msgs = (devStore.messages || []).filter(m =>
          (m.sender_id === userA && m.receiver_id === userB) ||
          (m.sender_id === userB && m.receiver_id === userA)
        );
        return new Response(JSON.stringify({ messages: msgs }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      const pairs = new Map();
      for (const m of (devStore.messages || [])) {
        if (m.sender_id.startsWith('candidate_') || m.receiver_id.startsWith('candidate_')) continue;
        const key = [m.sender_id, m.receiver_id].sort().join('___');
        const existing = pairs.get(key);
        if (!existing) {
          pairs.set(key, {
            user_a_id: m.sender_id,
            user_a_name: m.sender_id,
            user_b_id: m.receiver_id,
            user_b_name: m.receiver_id,
            last_message: m.content,
            message_count: 1,
            last_activity: m.created_at
          });
        } else {
          existing.message_count++;
          existing.last_message = m.content;
          existing.last_activity = m.created_at;
        }
      }
      return new Response(JSON.stringify({ conversations: Array.from(pairs.values()) }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    } catch {
      return new Response(JSON.stringify({ conversations: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  }

  try {
    await ensureDatabaseSchema(db);

    if (userA && userB) {
      const messages = await db.prepare(`
        SELECT 
          m.id, 
          m.sender_id, 
          m.receiver_id, 
          m.content, 
          m.is_read,
          m.created_at,
          COALESCE(NULLIF(u_sender.nombre_actual, ''), NULLIF(u_sender.nombre_completo, ''), NULLIF(u_sender.name, ''), u_sender.email, m.sender_id) as sender_name,
          COALESCE(u_sender.avatar_url, u_sender.image) as sender_image
        FROM messages m
        LEFT JOIN users u_sender ON u_sender.id = m.sender_id
        WHERE (m.sender_id = ? AND m.receiver_id = ?) 
           OR (m.sender_id = ? AND m.receiver_id = ?)
        ORDER BY m.id ASC
        LIMIT 200
      `).bind(userA, userB, userB, userA).all();

      return new Response(JSON.stringify({ messages: messages?.results || [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const convs = await db.prepare(`
      SELECT 
        MIN(m.sender_id, m.receiver_id) as user_a_id,
        MAX(m.sender_id, m.receiver_id) as user_b_id,
        COALESCE(NULLIF(u1.nombre_actual, ''), NULLIF(u1.nombre_completo, ''), NULLIF(u1.name, ''), u1.email, MIN(m.sender_id, m.receiver_id)) as user_a_name,
        COALESCE(NULLIF(u2.nombre_actual, ''), NULLIF(u2.nombre_completo, ''), NULLIF(u2.name, ''), u2.email, MAX(m.sender_id, m.receiver_id)) as user_b_name,
        COALESCE(u1.avatar_url, u1.image) as user_a_image,
        COALESCE(u2.avatar_url, u2.image) as user_b_image,
        COUNT(m.id) as message_count,
        MAX(m.id) as last_msg_id,
        MAX(m.created_at) as last_activity
      FROM messages m
      LEFT JOIN users u1 ON u1.id = MIN(m.sender_id, m.receiver_id)
      LEFT JOIN users u2 ON u2.id = MAX(m.sender_id, m.receiver_id)
      WHERE m.sender_id NOT LIKE 'candidate_%' 
        AND m.receiver_id NOT LIKE 'candidate_%'
        AND m.sender_id NOT LIKE 'guide_%'
        AND m.receiver_id NOT LIKE 'guide_%'
        AND m.sender_id != 'zodia_bot' 
        AND m.receiver_id != 'zodia_bot'
      GROUP BY MIN(m.sender_id, m.receiver_id), MAX(m.sender_id, m.receiver_id)
      ORDER BY last_msg_id DESC
      LIMIT 60
    `).all();

    const rows = convs?.results || [];
    const lastIds = rows.map(r => r.last_msg_id).filter(Boolean);
    let lastMsgMap = new Map();

    if (lastIds.length > 0) {
      const lastMsgs = await db.prepare(`
        SELECT id, content FROM messages WHERE id IN (${lastIds.map(() => '?').join(',')})
      `).bind(...lastIds).all().catch(() => ({ results: [] }));
      lastMsgMap = new Map((lastMsgs.results || []).map(m => [m.id, m.content]));
    }

    const conversations = rows.map(r => ({
      ...r,
      user_a_image: resolveAstralImage({ image: r.user_a_image, name: r.user_a_name }, 'avatar'),
      user_b_image: resolveAstralImage({ image: r.user_b_image, name: r.user_b_name }, 'avatar'),
      last_message: lastMsgMap.get(r.last_msg_id) || ''
    }));

    return new Response(JSON.stringify({ conversations }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}

/**
 * DELETE /api/admin/conversations
 * - ?messageId=<id>: elimina un mensaje individual
 * - ?userA=<id>&userB=<id>: elimina toda la conversación entre ambos usuarios
 */
export async function DELETE(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const messageId = searchParams.get('messageId');
    const userA = searchParams.get('userA');
    const userB = searchParams.get('userB');

    const db = await getDB();

    if (userA && userB) {
      if (db) {
        await db.prepare(`
          DELETE FROM messages
          WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
        `).bind(userA, userB, userB, userA).run();
      }
      return new Response(JSON.stringify({ success: true, clearedChat: true }), { status: 200 });
    }

    if (!messageId) {
      return new Response(JSON.stringify({ error: 'messageId o userA+userB requerido' }), { status: 400 });
    }

    if (db) {
      await db.prepare("DELETE FROM messages WHERE id = ?").bind(messageId).run();
    }

    return new Response(JSON.stringify({ success: true, deletedMessageId: messageId }), { status: 200 });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
