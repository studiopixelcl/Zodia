import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB, getR2Bucket } from '../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { sendNotification } from '../../../lib/push-notifications';
import { isPairBlocked } from '../../../lib/blocks';
import { checkRateLimit } from '../../../lib/security';

export const runtime = 'edge';

const ALLOWED_REACTIONS = new Set(['❤️', '🔥', '✨', '😂', '🌙', '🔮']);

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function tryParseStructured(content) {
  if (!content || typeof content !== 'string') return null;
  const trimmed = content.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && parsed.type) return parsed;
  } catch {}
  return null;
}

function sanitizeContentForClient(content) {
  const parsed = tryParseStructured(content);
  if (!parsed) return content;

  // Para fotos efímeras (1 sola vista), nunca exponer imageUrl ni imageKey en el listado general
  if (parsed.type === 'image' && parsed.viewOnce) {
    return JSON.stringify({
      type: 'image',
      viewOnce: true,
      viewed: Boolean(parsed.viewed),
      viewedAt: parsed.viewedAt || null,
      caption: parsed.caption || '',
      replyTo: parsed.replyTo || null
    });
  }
  return content;
}

function sanitizeMessageRow(row) {
  if (!row) return row;
  return {
    ...row,
    content: sanitizeContentForClient(row.content),
    reactions: row.reactions || '{}'
  };
}

function buildMessagePreview(cleanContent) {
  if (!cleanContent || typeof cleanContent !== 'string') return '';
  const parsed = tryParseStructured(cleanContent);
  if (parsed) {
    if (parsed.type === 'audio') {
      return '🎤 Te envió una nota de voz cósmica';
    }
    if (parsed.type === 'image') {
      if (parsed.viewOnce) {
        return parsed.viewed ? '✨ Foto efímera vista' : '🔒 Te envió una foto efímera (1 vista)';
      }
      if (parsed.caption) {
        const cap = String(parsed.caption).trim();
        return `📷 ${cap.length > 45 ? cap.slice(0, 45) + '...' : cap}`;
      }
      return '📷 Te envió una foto cósmica';
    }
    if (parsed.type === 'reply') {
      const txt = String(parsed.text || '').trim();
      return `↩ ${txt.length > 46 ? txt.slice(0, 46) + '...' : txt}`;
    }
    if (parsed.type === 'cosmic_prompt') {
      const q = String(parsed.question || 'Pregunta cósmica para dos').trim();
      return `✨ ${q.length > 46 ? q.slice(0, 46) + '...' : q}`;
    }
    if (parsed.type === 'game_invite') {
      const label = String(parsed.label || 'Juego Astral').trim();
      return `🎮 Te invitó a jugar ${label}`;
    }
  }
  return cleanContent.length > 50 ? cleanContent.slice(0, 50) + '...' : cleanContent;
}

function extractR2KeyFromStructured(parsed) {
  if (!parsed || typeof parsed !== 'object') return null;
  if (typeof parsed.imageKey === 'string' && parsed.imageKey.trim()) {
    return parsed.imageKey.trim();
  }
  const url = parsed.imageUrl || parsed.audioUrl || '';
  if (typeof url === 'string' && url.includes('/api/media/')) {
    const idx = url.indexOf('/api/media/');
    const key = url.slice(idx + '/api/media/'.length).split('?')[0];
    return key || null;
  }
  return null;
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

      for (const m of filtered) {
        if (m.sender_id === withUserId && !m.is_read) {
          m.is_read = 1;
        }
      }

      if (hasAfterId) {
        const incremental = filtered
          .filter(m => typeof m.id === 'number' && m.id > afterId)
          .map(sanitizeMessageRow);
        const myReadMsgs = filtered.filter(m => (m.sender_id === myId || m.sender_id === myRawId) && m.is_read);
        const readUpToId = myReadMsgs.length > 0 ? Math.max(...myReadMsgs.map(m => Number(m.id) || 0)) : 0;
        const recentSlice = filtered.slice(-80).map(m => ({
          id: m.id,
          content: sanitizeContentForClient(m.content),
          is_read: m.is_read || 0,
          reactions: m.reactions || '{}'
        }));
        const minRecentId = recentSlice.length > 0 ? Math.min(...recentSlice.map(r => Number(r.id) || 0)) : 0;
        return NextResponse.json({
          messages: incremental,
          readUpToId,
          recentSync: recentSlice,
          minRecentId,
          hasAnyMessages: filtered.length > 0
        });
      }

      return NextResponse.json(filtered.slice(-200).map(sanitizeMessageRow));
    } catch {
      return NextResponse.json(hasAfterId ? { messages: [], readUpToId: 0, recentSync: [], minRecentId: 0, hasAnyMessages: true } : []);
    }
  }

  try {
    await ensureDatabaseSchema(db);

    let otherCanonicalId = withUserId;
    const otherUser = await db.prepare(
      "SELECT id FROM users WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))"
    ).bind(withUserId, withUserId.toLowerCase().trim()).first().catch(() => null);

    if (otherUser?.id) otherCanonicalId = otherUser.id;

    // Verificar si existe un bloqueo bidireccional entre ambos usuarios
    if (await isPairBlocked(db, myId, otherCanonicalId, myRawId, withUserId)) {
      return NextResponse.json(
        hasAfterId
          ? { messages: [], readUpToId: 0, recentSync: [], minRecentId: 0, hasAnyMessages: false, blocked: true }
          : []
      );
    }

    // Marcar como leídos los mensajes recibidos del remitente
    await db.prepare(`
      UPDATE messages 
      SET is_read = 1 
      WHERE receiver_id IN (?, ?) AND sender_id IN (?, ?) AND COALESCE(is_read, 0) = 0
    `).bind(myId, myRawId, otherCanonicalId, withUserId).run().catch(() => {});

    // Polling incremental: mensajes nuevos + recibos de lectura + sincronización en vivo de reacciones, fotos efímeras y borrados
    if (hasAfterId && afterId > 0) {
      const [newMsgsResult, readStateRow, recentRowsResult] = await Promise.all([
        db.prepare(`
          SELECT id, sender_id, receiver_id, content, is_read, COALESCE(reactions, '{}') AS reactions, created_at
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
        `).bind(myId, myRawId, otherCanonicalId, withUserId).first().catch(() => null),

        db.prepare(`
          SELECT id, content, is_read, COALESCE(reactions, '{}') AS reactions
          FROM messages
          WHERE (sender_id IN (?, ?) AND receiver_id IN (?, ?))
             OR (sender_id IN (?, ?) AND receiver_id IN (?, ?))
          ORDER BY id DESC
          LIMIT 80
        `).bind(
          myId, myRawId, otherCanonicalId, withUserId,
          otherCanonicalId, withUserId, myId, myRawId
        ).all().catch(() => ({ results: [] }))
      ]);

      const recentRaw = recentRowsResult.results || [];
      const recentSync = recentRaw.map(r => ({
        id: r.id,
        content: sanitizeContentForClient(r.content),
        is_read: r.is_read,
        reactions: r.reactions || '{}'
      }));
      const minRecentId = recentSync.length > 0
        ? Math.min(...recentSync.map(r => Number(r.id) || 0))
        : 0;

      return NextResponse.json({
        messages: (newMsgsResult.results || []).map(sanitizeMessageRow),
        readUpToId: Number(readStateRow?.max_read_id || 0),
        recentSync,
        minRecentId,
        hasAnyMessages: recentSync.length > 0
      });
    }

    // Carga inicial acotada a los últimos 200 mensajes en orden cronológico
    const messages = await db.prepare(`
      SELECT id, sender_id, receiver_id, content, is_read, reactions, created_at
      FROM (
        SELECT id, sender_id, receiver_id, content, is_read, COALESCE(reactions, '{}') AS reactions, created_at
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

    return NextResponse.json((messages.results || []).map(sanitizeMessageRow));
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
      const rl = await checkRateLimit(db, `msg:${myId}`, 50, 300);
      if (!rl.allowed) {
        return NextResponse.json({ error: 'Enviaste muchos mensajes seguidos. Espera un momento.' }, { status: 429 });
      }
      targetUser = await db.prepare(
        "SELECT id, name, email FROM users WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))"
      ).bind(receiverId, receiverId.toLowerCase().trim()).first();

      if (targetUser?.id) {
        actualReceiverId = targetUser.id;
      }

      if (await isPairBlocked(db, myId, actualReceiverId, resolveUserId(token), receiverId)) {
        return NextResponse.json({ error: "No es posible enviar mensajes a este usuario." }, { status: 403 });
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
  const nowIso = new Date().toISOString();
  const userMsgObj = {
    id: Date.now(),
    sender_id: myId,
    receiver_id: actualReceiverId,
    content: cleanContent,
    is_read: 0,
    reactions: '{}',
    created_at: nowIso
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
        created_at: nowIso
      });
    } catch {}
    return NextResponse.json(sanitizeMessageRow(userMsgObj));
  }

  try {
    const result = await db.prepare(`
      INSERT INTO messages (sender_id, receiver_id, content, is_read, reactions)
      VALUES (?, ?, ?, 0, '{}')
    `).bind(myId, actualReceiverId, cleanContent).run();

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

    return NextResponse.json(sanitizeMessageRow({
      id: result.meta?.last_row_id ?? Date.now(),
      sender_id: myId,
      receiver_id: actualReceiverId,
      content: cleanContent,
      is_read: 0,
      reactions: '{}',
      created_at: nowIso
    }));
  } catch (err) {
    console.error("Error al enviar mensaje:", err);
    return NextResponse.json({ error: "Fallo al transmitir el mensaje místico.", details: err.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  }

  const { action, messageId, emoji } = body;
  const numericId = Number(messageId);
  if (!action || !numericId) {
    return NextResponse.json({ error: "action y messageId requeridos" }, { status: 400 });
  }

  const db = await getDB();
  const myCanonicalId = await resolveCanonicalUserId(db, token);
  const myRawId = resolveUserId(token);
  const myId = myCanonicalId || myRawId;

  // Fallback devStore
  if (!db) {
    try {
      const { devStore } = await import('../../../lib/dev-store');
      const msg = (devStore.messages || []).find(m => Number(m.id) === numericId);
      if (!msg) return NextResponse.json({ error: "Mensaje no encontrado" }, { status: 404 });

      if (action === 'react') {
        if (!ALLOWED_REACTIONS.has(emoji)) {
          return NextResponse.json({ error: "Reacción no válida" }, { status: 400 });
        }
        let map = {};
        try { map = JSON.parse(msg.reactions || '{}') || {}; } catch {}
        if (map[myId] === emoji) {
          delete map[myId];
        } else {
          map[myId] = emoji;
        }
        msg.reactions = JSON.stringify(map);
        return NextResponse.json({ success: true, messageId: numericId, reactions: msg.reactions });
      }

      if (action === 'open_ephemeral') {
        if (msg.receiver_id !== myId && msg.receiver_id !== myRawId) {
          return NextResponse.json({ error: "Solo el destinatario puede abrir esta foto efímera." }, { status: 403 });
        }
        const parsed = tryParseStructured(msg.content);
        if (!parsed || parsed.type !== 'image' || !parsed.viewOnce) {
          return NextResponse.json({ error: "Este mensaje no es una foto efímera." }, { status: 400 });
        }
        if (parsed.viewed) {
          return NextResponse.json({ error: "Esta foto efímera ya fue vista.", alreadyViewed: true }, { status: 410 });
        }
        const dataUrl = parsed.imageUrl;
        const consumedPayload = JSON.stringify({
          type: 'image',
          viewOnce: true,
          viewed: true,
          viewedAt: new Date().toISOString(),
          caption: parsed.caption || '',
          replyTo: parsed.replyTo || null
        });
        msg.content = consumedPayload;
        return NextResponse.json({
          success: true,
          messageId: numericId,
          ephemeralDataUrl: dataUrl,
          caption: parsed.caption || '',
          durationSeconds: 10,
          updatedContent: consumedPayload
        });
      }
    } catch {}
    return NextResponse.json({ error: "Acción no disponible" }, { status: 400 });
  }

  try {
    await ensureDatabaseSchema(db);
    const msg = await db.prepare(
      "SELECT id, sender_id, receiver_id, content, COALESCE(reactions, '{}') AS reactions FROM messages WHERE id = ?"
    ).bind(numericId).first();

    if (!msg) {
      return NextResponse.json({ error: "Mensaje no encontrado" }, { status: 404 });
    }

    const isParticipant =
      msg.sender_id === myId || msg.sender_id === myRawId ||
      msg.receiver_id === myId || msg.receiver_id === myRawId;

    if (!isParticipant) {
      return NextResponse.json({ error: "No autorizado sobre este mensaje" }, { status: 403 });
    }

    // ── ACCIÓN 1: REACCIONAR CON EMOJI ──
    if (action === 'react') {
      if (!ALLOWED_REACTIONS.has(emoji)) {
        return NextResponse.json({ error: "Emoji no soportado" }, { status: 400 });
      }
      let reactionsMap = {};
      try {
        reactionsMap = JSON.parse(msg.reactions || '{}') || {};
      } catch {
        reactionsMap = {};
      }

      // Limpiar posibles claves duplicadas por rawId
      const currentEmoji = reactionsMap[myId] || reactionsMap[myRawId];
      delete reactionsMap[myRawId];

      if (currentEmoji === emoji) {
        delete reactionsMap[myId];
      } else {
        reactionsMap[myId] = emoji;
      }

      const serialized = JSON.stringify(reactionsMap);
      await db.prepare(
        "UPDATE messages SET reactions = ? WHERE id = ?"
      ).bind(serialized, numericId).run();

      return NextResponse.json({
        success: true,
        messageId: numericId,
        reactions: serialized
      });
    }

    // ── ACCIÓN 2: ABRIR Y DESTRUIR FOTO EFÍMERA (1 SOLA VISTA • 10S) ──
    if (action === 'open_ephemeral') {
      const isReceiver = msg.receiver_id === myId || msg.receiver_id === myRawId;
      if (!isReceiver) {
        return NextResponse.json({ error: "Solo la persona destinataria puede revelar una foto de 1 vista." }, { status: 403 });
      }

      const parsed = tryParseStructured(msg.content);
      if (!parsed || parsed.type !== 'image' || !parsed.viewOnce) {
        return NextResponse.json({ error: "El mensaje no corresponde a una foto efímera." }, { status: 400 });
      }

      if (parsed.viewed) {
        return NextResponse.json({ error: "Esta foto efímera ya fue revelada y autodestruida.", alreadyViewed: true }, { status: 410 });
      }

      let ephemeralDataUrl = null;
      const r2Key = extractR2KeyFromStructured(parsed);
      const bucket = await getR2Bucket();

      if (bucket && r2Key) {
        try {
          const obj = await bucket.get(r2Key);
          if (obj) {
            const buf = await obj.arrayBuffer();
            const contentType = obj.httpMetadata?.contentType || 'image/webp';
            ephemeralDataUrl = `data:${contentType};base64,${arrayBufferToBase64(buf)}`;
          }
          await bucket.delete(r2Key).catch(() => {});
        } catch (r2Err) {
          console.warn('[open_ephemeral] Error leyendo/borrando de R2:', r2Err.message);
        }
      }

      if (!ephemeralDataUrl && typeof parsed.imageUrl === 'string' && parsed.imageUrl.startsWith('data:')) {
        ephemeralDataUrl = parsed.imageUrl;
      }

      const consumedPayload = JSON.stringify({
        type: 'image',
        viewOnce: true,
        viewed: true,
        viewedAt: new Date().toISOString(),
        caption: parsed.caption || '',
        replyTo: parsed.replyTo || null
      });

      await db.prepare(
        "UPDATE messages SET content = ?, is_read = 1 WHERE id = ?"
      ).bind(consumedPayload, numericId).run();

      if (!ephemeralDataUrl) {
        return NextResponse.json({ error: "El archivo efímero ya expiró del almacenamiento.", alreadyViewed: true }, { status: 410 });
      }

      return NextResponse.json({
        success: true,
        messageId: numericId,
        ephemeralDataUrl,
        caption: parsed.caption || '',
        durationSeconds: 10,
        updatedContent: consumedPayload
      });
    }

    return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
  } catch (err) {
    console.error("Error en PATCH /api/messages:", err);
    return NextResponse.json({ error: "Error procesando la actualización del mensaje." }, { status: 500 });
  }
}

export async function DELETE(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const numericId = Number(searchParams.get('messageId'));
  if (!numericId) {
    return NextResponse.json({ error: "messageId requerido" }, { status: 400 });
  }

  const db = await getDB();
  const myCanonicalId = await resolveCanonicalUserId(db, token);
  const myRawId = resolveUserId(token);
  const myId = myCanonicalId || myRawId;

  if (!db) {
    try {
      const { devStore } = await import('../../../lib/dev-store');
      const idx = (devStore.messages || []).findIndex(
        m => Number(m.id) === numericId && (m.sender_id === myId || m.sender_id === myRawId)
      );
      if (idx === -1) return NextResponse.json({ error: "No encontrado o sin permiso" }, { status: 403 });
      devStore.messages.splice(idx, 1);
      return NextResponse.json({ success: true, deletedId: numericId });
    } catch {
      return NextResponse.json({ error: "Error local" }, { status: 500 });
    }
  }

  try {
    await ensureDatabaseSchema(db);
    const msg = await db.prepare(
      "SELECT id, sender_id, content FROM messages WHERE id = ?"
    ).bind(numericId).first();

    if (!msg) {
      return NextResponse.json({ error: "Mensaje no encontrado" }, { status: 404 });
    }

    if (msg.sender_id !== myId && msg.sender_id !== myRawId) {
      return NextResponse.json({ error: "Solo puedes eliminar mensajes enviados por ti." }, { status: 403 });
    }

    // Limpiar archivo adjunto en R2 si existía
    const parsed = tryParseStructured(msg.content);
    const r2Key = extractR2KeyFromStructured(parsed);
    if (r2Key) {
      const bucket = await getR2Bucket();
      if (bucket) {
        await bucket.delete(r2Key).catch(() => {});
      }
    }

    await db.prepare("DELETE FROM messages WHERE id = ?").bind(numericId).run();

    return NextResponse.json({ success: true, deletedId: numericId });
  } catch (err) {
    console.error("Error en DELETE /api/messages:", err);
    return NextResponse.json({ error: "No se pudo eliminar el mensaje." }, { status: 500 });
  }
}
