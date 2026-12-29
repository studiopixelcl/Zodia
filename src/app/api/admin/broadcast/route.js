import { checkAdminSession } from '../../../../lib/admin-auth';
import { getDB } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { sendNotification } from '../../../../lib/push-notifications';
import { getAstralAvatarDataUri } from '../../../../lib/astral-avatar';
import { logAdminAction } from '../../../../lib/admin-audit';

export const runtime = 'edge';

/**
 * POST /api/admin/broadcast - Envío de mensajes masivos (segmentables) o privados oficiales
 */
export async function POST(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  try {
    const { type, targetUserId, message, elementFilter = 'Todos', signFilter = 'Todos', rpgOnly = false } = await request.json();

    if (!message || !message.trim()) {
      return new Response(JSON.stringify({ error: 'El contenido del mensaje no puede estar vacío.' }), { status: 400 });
    }

    const cleanMessage = message.trim();
    const ADMIN_BOT_ID = 'admin_zodia';
    const ADMIN_BOT_NAME = 'Zodia Oficial ✨';
    const ADMIN_BOT_EMAIL = 'admin@zodia.eter';
    const ADMIN_BOT_IMAGE = getAstralAvatarDataUri({ name: 'Zodia Oficial', sign: 'Cosmos', element: 'Éter', variant: 'avatar' });

    const db = await getDB();
    if (!db) {
      return new Response(JSON.stringify({
        success: true,
        mock: true,
        type,
        sentCount: type === 'broadcast' ? 14 : 1,
        message: 'Mensaje simulado enviado con éxito.'
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }

    await ensureDatabaseSchema(db);

    await db.prepare(`
      INSERT INTO users (id, email, name, image, status)
      VALUES (?, ?, ?, ?, 'active')
      ON CONFLICT(id) DO UPDATE SET image = excluded.image, name = excluded.name
    `).bind(ADMIN_BOT_ID, ADMIN_BOT_EMAIL, ADMIN_BOT_NAME, ADMIN_BOT_IMAGE).run();

    // 1. Mensaje Privado oficial a un usuario específico
    if (type === 'private') {
      if (!targetUserId) {
        return new Response(JSON.stringify({ error: 'targetUserId es requerido para mensajes privados.' }), { status: 400 });
      }

      await db.prepare(`
        INSERT INTO messages (sender_id, receiver_id, content, is_read)
        VALUES (?, ?, ?, 0)
      `).bind(ADMIN_BOT_ID, targetUserId, cleanMessage).run();

      await sendNotification({
        db,
        userId: targetUserId,
        title: 'Mensaje de Zodia Oficial ✨',
        body: cleanMessage.length > 80 ? cleanMessage.slice(0, 80) + '...' : cleanMessage,
        url: `/zodia/dashboard?tab=vinculos&userId=${ADMIN_BOT_ID}`,
        type: 'message'
      }).catch(() => {});

      await db.prepare(`
        INSERT INTO admin_broadcast_logs (type, audience, message, sent_count)
        VALUES ('private', ?, ?, 1)
      `).bind(`Usuario: ${targetUserId}`, cleanMessage).run().catch(() => {});
      await logAdminAction(db, {
        action: 'send_private_message',
        targetType: 'user',
        targetId: targetUserId,
        details: cleanMessage.slice(0, 120)
      });

      return new Response(JSON.stringify({ success: true, type: 'private', sentTo: targetUserId }), { status: 200 });
    }

    // 2. Mensaje Masivo (Broadcast) segmentable por Elemento, Signo o Jugadores RPG
    if (type === 'broadcast') {
      let query = `
        SELECT u.id
        FROM users u
        LEFT JOIN astral_profiles p ON p.user_id = u.id
        ${rpgOnly ? 'INNER JOIN rpg_profiles r ON r.user_id = u.id' : ''}
        WHERE u.id != ?
          AND u.id NOT LIKE 'candidate_%'
          AND u.id NOT LIKE 'guide_%'
          AND u.id != 'zodia_bot'
          AND (u.email IS NULL OR u.email NOT LIKE '%@zodia.eter')
          AND COALESCE(u.status, 'active') = 'active'
      `;
      const binds = [ADMIN_BOT_ID];

      if (elementFilter && elementFilter !== 'Todos') {
        query += ` AND LOWER(COALESCE(p.element, '')) = LOWER(?)`;
        binds.push(elementFilter);
      }
      if (signFilter && signFilter !== 'Todos') {
        query += ` AND LOWER(COALESCE(p.sign, '')) = LOWER(?)`;
        binds.push(signFilter);
      }

      const allUsers = await db.prepare(query).bind(...binds).all();
      const userList = allUsers?.results || [];

      if (userList.length > 0) {
        const preview = cleanMessage.length > 80 ? cleanMessage.slice(0, 80) + '...' : cleanMessage;
        const msgStmts = userList.map(u =>
          db.prepare(`INSERT INTO messages (sender_id, receiver_id, content, is_read) VALUES (?, ?, ?, 0)`)
            .bind(ADMIN_BOT_ID, u.id, cleanMessage)
        );
        const notifStmts = userList.map(u =>
          db.prepare(`INSERT INTO notifications (user_id, title, body, url, type, read) VALUES (?, ?, ?, ?, 'astral', 0)`)
            .bind(u.id, 'Comunicado de Zodia Oficial ✨', preview, `/zodia/dashboard?tab=vinculos&userId=${ADMIN_BOT_ID}`)
        );

        // Ejecutar en lotes de 50 para respetar límites de D1 batch
        const allStmts = [...msgStmts, ...notifStmts];
        for (let i = 0; i < allStmts.length; i += 50) {
          await db.batch(allStmts.slice(i, i + 50));
        }
      }

      const audienceParts = [];
      if (rpgOnly) audienceParts.push('Solo RPG/Zelios');
      if (elementFilter && elementFilter !== 'Todos') audienceParts.push(`Elem: ${elementFilter}`);
      if (signFilter && signFilter !== 'Todos') audienceParts.push(`Signo: ${signFilter}`);
      const audienceLabel = audienceParts.length > 0 ? audienceParts.join(' · ') : 'Todos los activos';

      await db.prepare(`
        INSERT INTO admin_broadcast_logs (type, audience, message, sent_count)
        VALUES ('broadcast', ?, ?, ?)
      `).bind(audienceLabel, cleanMessage, userList.length).run().catch(() => {});
      await logAdminAction(db, {
        action: 'send_broadcast',
        targetType: 'broadcast',
        details: `${audienceLabel} (${userList.length} enviados): ${cleanMessage.slice(0, 90)}`
      });

      return new Response(JSON.stringify({
        success: true,
        type: 'broadcast',
        sentCount: userList.length,
        totalRecipients: userList.length
      }), { status: 200 });
    }

    return new Response(JSON.stringify({ error: 'Tipo de mensaje inválido (debe ser "broadcast" o "private")' }), { status: 400 });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
