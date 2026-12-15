import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB } from '../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { sendNotification } from '../../../lib/push-notifications';

export const runtime = 'edge';

function buildMessagePreview(cleanContent) {
  if (!cleanContent || typeof cleanContent !== 'string') return '';
  if (cleanContent.includes('"type":"audio"')) {
    return '🎤 Te envió una nota de voz cósmica';
  }
  if (cleanContent.includes('"type":"image"')) {
    try {
      const parsed = JSON.parse(cleanContent);
      if (parsed?.caption) {
        const cap = parsed.caption.trim();
        return `📷 ${cap.length > 45 ? cap.slice(0, 45) + '...' : cap}`;
      }
    } catch {}
    return '📷 Te envió una foto cósmica';
  }
  return cleanContent.length > 50 ? cleanContent.slice(0, 50) + '...' : cleanContent;
}

export async function GET(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const withUserId = searchParams.get('with');
  const hasAfterId = searchParams.has('afterId');
  const afterId = parseInt(searchParams.get('afterId') || '0', 10) || 0;

  if (!withUserId) {
    return NextResponse.json({ error: "Parámetro 'with' requerido." }, { status: 400 });
  }

  const db = await getDB();
  const myCanonicalId = await resolveCanonicalUserId(db, token);
  const myRawId = resolveUserId(token);
  const myId = myCanonicalId || myRawId;

  if (!db) {
    try {
      const { devStore } = await import('../../../lib/dev-store');
      const filtered = (devStore.messages || []).filter(m =>
        ((m.sender_id === myId || m.sender_id === myRawId) && m.receiver_id === withUserId) ||
        (m.sender_id === withUserId && (m.receiver_id === myId || m.receiver_id === myRawId))
      );

      // Marcar como leídos los recibidos
      for (const m of filtered) {
        if (m.sender_id === withUserId && !m.is_read) {
          m.is_read = 1;
        }
      }

      if (hasAfterId) {
        const incremental = filtered.filter(m => typeof m.id === 'number' && m.id > afterId);
        const myReadMsgs = filtered.filter(m => (m.sender_id === myId || m.sender_id === myRawId) && m.is_read);
        const readUpToId = myReadMsgs.length > 0 ? Math.max(...myReadMsgs.map(m => Number(m.id) || 0)) : 0;
        return NextResponse.json({ messages: incremental, readUpToId });
      }

      return NextResponse.json(filtered.slice(-200));
    } catch {
      return NextResponse.json(hasAfterId ? { messages: [], readUpToId: 0 } : []);
    }
  }

  try {
    await ensureDatabaseSchema(db);

    let otherCanonicalId = withUserId;
    const otherUser = await db.prepare(
      "SELECT id FROM users WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))"
    ).bind(withUserId, withUserId.toLowerCase().trim()).first().catch(() => null);

    if (otherUser?.id) otherCanonicalId = otherUser.id;

    // Marcar como leídos los mensajes recibidos del remitente
    await db.prepare(`
      UPDATE messages 
      SET is_read = 1 
      WHERE receiver_id IN (?, ?) AND sender_id IN (?, ?) AND COALESCE(is_read, 0) = 0
    `).bind(myId, myRawId, otherCanonicalId, withUserId).run().catch(() => {});

    // Polling incremental: solo traer mensajes con id > afterId + último ID leído por la contraparte
    if (hasAfterId && afterId > 0) {
      const [newMsgsResult, readStateRow] = await Promise.all([
        db.prepare(`
          SELECT id, sender_id, receiver_id, content, is_read, created_at
          FROM messages
          WHERE ((sender_id IN (?, ?) AND receiver_id IN (?, ?))
              OR (sender_id IN (?, ?) AND receiver_id IN (?, ?)))
            AND id > ?
          ORDER BY id ASC
        `).bind(
          myId, myRawId, otherCanonicalId, withUserId,
          otherCanonicalId, withUserId, myId, myRawId,
          afterId
        ).all(),

        db.prepare(`
          SELECT MAX(id) AS max_read_id
          FROM messages
          WHERE sender_id IN (?, ?) AND receiver_id IN (?, ?) AND is_read = 1
        `).bind(myId, myRawId, otherCanonicalId, withUserId).first().catch(() => null)
      ]);

      return NextResponse.json({
        messages: newMsgsResult.results || [],
        readUpToId: Number(readStateRow?.max_read_id || 0)
      });
    }

    // Carga inicial acotada a los últimos 200 mensajes en orden cronológico
    const messages = await db.prepare(`
      SELECT id, sender_id, receiver_id, content, is_read, created_at
      FROM (
        SELECT id, sender_id, receiver_id, content, is_read, created_at
        FROM messages
        WHERE (sender_id IN (?, ?) AND receiver_id IN (?, ?)) 
           OR (sender_id IN (?, ?) AND receiver_id IN (?, ?))
        ORDER BY id DESC
        LIMIT 200
      )
      ORDER BY id ASC
    `).bind(
      myId, myRawId, otherCanonicalId, withUserId,
      otherCanonicalId, withUserId, myId, myRawId
    ).all();

    return NextResponse.json(messages.results || []);
  } catch (err) {
    console.error("Error al obtener mensajes:", err);
    return NextResponse.json({ error: "Fallo al obtener el historial de mensajes." }, { status: 500 });
  }
}

export async function POST(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const db = await getDB();
  const myId = await resolveCanonicalUserId(db, token);

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }

  const { receiverId, content } = body;
  if (!receiverId || !content || !content.trim()) {
    return NextResponse.json({ error: "Destinatario y contenido son requeridos." }, { status: 400 });
  }

  let actualReceiverId = receiverId;
  let targetUser = null;

  if (db) {
    try {
      await ensureDatabaseSchema(db);
      targetUser = await db.prepare(
        "SELECT id, name, email FROM users WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))"
      ).bind(receiverId, receiverId.toLowerCase().trim()).first();

      if (targetUser?.id) {
        actualReceiverId = targetUser.id;
      }
    } catch (e) {
      console.warn('[POST /api/messages] Resolver targetUser warning:', e.message);
    }
  }

  if (actualReceiverId.startsWith('candidate_') || actualReceiverId.startsWith('guide_') || actualReceiverId === 'zodia_bot') {
    return NextResponse.json({ error: "No es posible enviar mensajes a perfiles simulados." }, { status: 400 });
  }

  const cleanContent = content.trim();
  const preview = buildMessagePreview(cleanContent);
  const userMsgObj = {
    id: Date.now(),
    sender_id: myId,
    receiver_id: actualReceiverId,
    content: cleanContent,
    is_read: 0,
    created_at: new Date().toISOString()
  };

  if (!db) {
    try {
      const { devStore } = await import('../../../lib/dev-store');
      devStore.messages.push(userMsgObj);
      const exists = (devStore.resonances || []).some(
        r => (r.user_a_id === myId && r.user_b_id === actualReceiverId) || (r.user_a_id === actualReceiverId && r.user_b_id === myId)
      );
      if (!exists) {
        devStore.resonances.push({ user_a_id: myId, user_b_id: actualReceiverId, score: 92 });
      }
      devStore.notifications.unshift({
        id: Date.now(),
        user_id: actualReceiverId,
        title: `${token.name || 'Alguien'} te envió un mensaje 💬`,
        body: preview,
        url: `/zodia/dashboard?tab=vinculos&userId=${myId}`,
        type: 'message',
        is_read: 0,
        created_at: new Date().toISOString()
      });
    } catch {}
    return NextResponse.json(userMsgObj);
  }

  try {
    // 1. Guardar mensaje del usuario
    const result = await db.prepare(`
      INSERT INTO messages (sender_id, receiver_id, content, is_read)
      VALUES (?, ?, ?, 0)
    `).bind(myId, actualReceiverId, cleanContent).run();

    // 2. Garantizar que ambos usuarios estén vinculados en la tabla de resonancias
    try {
      const existingRes = await db.prepare(`
        SELECT id FROM resonances
        WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)
      `).bind(myId, actualReceiverId, actualReceiverId, myId).first();

      if (!existingRes) {
        await db.prepare(`
          INSERT INTO resonances (user_a_id, user_b_id, score)
          VALUES (?, ?, 92)
        `).bind(myId, actualReceiverId).run();
      }
    } catch (rErr) {
      console.warn('Error asegurando resonancia:', rErr.message);
    }

    // 3. Emitir notificación al destinatario
    const senderUser = await db.prepare(
      "SELECT name, nombre_actual FROM users WHERE id = ?"
    ).bind(myId).first().catch(() => null);
    const senderName = senderUser?.nombre_actual || senderUser?.name || token.name || 'Alguien';

    await sendNotification({
      db,
      userId: actualReceiverId,
      title: `${senderName} te envió un mensaje 💬`,
      body: preview,
      url: `/zodia/dashboard?tab=vinculos&userId=${myId}`,
      type: 'message'
    });

    return NextResponse.json({
      id: result.meta?.last_row_id ?? Date.now(),
      sender_id: myId,
      receiver_id: actualReceiverId,
      content: cleanContent,
      is_read: 0,
      created_at: new Date().toISOString()
    });
  } catch (err) {
    console.error("Error al enviar mensaje:", err);
    return NextResponse.json({ error: "Fallo al transmitir el mensaje místico.", details: err.message }, { status: 500 });
  }
}
