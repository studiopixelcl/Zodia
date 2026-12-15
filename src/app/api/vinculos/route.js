import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB } from '../../../lib/cloudflare';
import { calculateResonance } from '../../../lib/astrology';
import { resolveAstralImage, getAstralAvatarDataUri } from '../../../lib/astral-avatar';
import { ensureDatabaseSchema } from '../../../lib/db-init';

export const runtime = 'edge';

function isExcludedSystemId(id) {
  if (!id || typeof id !== 'string') return true;
  return (
    id.startsWith('candidate_') ||
    id.startsWith('guide_') ||
    id === 'zodia_bot'
  );
}

export async function GET(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const singleUserId = searchParams.get('userId')?.trim() || '';

  const db = await getDB();
  const myCanonicalId = await resolveCanonicalUserId(db, token);
  const myRawId = resolveUserId(token);
  const myId = myCanonicalId || myRawId;

  // ── MODO 1: CONSULTA PUNTUAL DE UN PERFIL PARA ABRIR CHAT NUEVO (?userId=...) ──
  if (singleUserId) {
    if (db) {
      try {
        await ensureDatabaseSchema(db);
        const myProfile = await db.prepare(
          "SELECT * FROM astral_profiles WHERE user_id IN (?, ?)"
        ).bind(myId, myRawId).first().catch(() => null);

        const other = await db.prepare(`
          SELECT 
            u.id,
            COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.nombre_completo, ''), NULLIF(u.name, ''), 'Sintonizador') AS name,
            COALESCE(u.avatar_url, u.image) AS image,
            p.sign, p.element, p.life_path_number, p.archetype, p.photos
          FROM users u
          LEFT JOIN astral_profiles p ON p.user_id = u.id
          WHERE u.id = ? OR (u.email IS NOT NULL AND LOWER(u.email) = LOWER(?))
        `).bind(singleUserId, singleUserId.toLowerCase()).first();

        if (other) {
          const affinityScore = (myProfile && other.sign)
            ? calculateResonance(myProfile, {
                element: other.element,
                lifePath: other.life_path_number,
                archetype: other.archetype
              })
            : 90;

          return NextResponse.json({
            user: {
              id: other.id,
              name: other.name || 'Sintonizador',
              image: resolveAstralImage(other, 'avatar'),
              sign: other.sign ?? 'Cosmos',
              element: other.element ?? 'Éter',
              path: other.life_path_number ?? '∞',
              affinity: `${affinityScore}%`,
              unreadCount: 0,
              lastMessage: null,
              lastMessageDate: null,
              lastMessageIsRead: true,
              isSelfSender: false,
              isNewMatch: true
            }
          });
        }
      } catch (err) {
        console.error("Error consultando usuario puntual en /api/vinculos:", err);
      }
    }

    const cleanName = singleUserId.replace(/^tuner_/, '').replace(/_/g, ' ') || 'Sintonizador';
    return NextResponse.json({
      user: {
        id: singleUserId,
        name: cleanName,
        image: getAstralAvatarDataUri({ name: cleanName, sign: 'Cosmos', element: 'Éter', variant: 'avatar' }),
        sign: 'Cosmos',
        element: 'Éter',
        path: '∞',
        affinity: '90%',
        unreadCount: 0,
        isNewMatch: true
      }
    });
  }

  // ── MODO 2: LISTA COMPLETA DE VÍNCULOS Y CONVERSACIONES (SIN N+1) ──
  let resultVinculos = [];

  if (db) {
    try {
      await ensureDatabaseSchema(db);

      const myProfile = await db.prepare(
        "SELECT * FROM astral_profiles WHERE user_id IN (?, ?)"
      ).bind(myId, myRawId).first().catch(() => null);

      // 1. Obtener todos los IDs conectados por resonances (matches) + resumen agregado de mensajes en una sola consulta
      const [resonancesRows, msgSummaryRows] = await Promise.all([
        db.prepare(`
          SELECT DISTINCT
            CASE WHEN user_a_id IN (?, ?) THEN user_b_id ELSE user_a_id END AS other_id
          FROM resonances
          WHERE user_a_id IN (?, ?) OR user_b_id IN (?, ?)
        `).bind(myId, myRawId, myId, myRawId, myId, myRawId).all().catch(() => ({ results: [] })),

        db.prepare(`
          SELECT
            CASE WHEN sender_id IN (?, ?) THEN receiver_id ELSE sender_id END AS other_id,
            MAX(id) AS last_msg_id,
            SUM(CASE WHEN receiver_id IN (?, ?) AND COALESCE(is_read, 0) = 0 THEN 1 ELSE 0 END) AS unread_count
          FROM messages
          WHERE sender_id IN (?, ?) OR receiver_id IN (?, ?)
          GROUP BY other_id
        `).bind(myId, myRawId, myId, myRawId, myId, myRawId, myId, myRawId).all().catch(() => ({ results: [] }))
      ]);

      const msgSummaryMap = new Map();
      const lastMsgIds = [];
      for (const row of (msgSummaryRows.results || [])) {
        if (!row.other_id || row.other_id === myId || row.other_id === myRawId || isExcludedSystemId(row.other_id)) {
          continue;
        }
        msgSummaryMap.set(row.other_id, {
          lastMsgId: row.last_msg_id,
          unreadCount: Number(row.unread_count || 0)
        });
        if (row.last_msg_id != null) {
          lastMsgIds.push(row.last_msg_id);
        }
      }

      const rawConnectedIds = new Set([
        ...(resonancesRows.results || []).map(r => r.other_id),
        ...Array.from(msgSummaryMap.keys())
      ]);

      const userIds = Array.from(rawConnectedIds).filter(
        id => id && id !== myId && id !== myRawId && !isExcludedSystemId(id)
      );

      if (userIds.length > 0) {
        // 2. Traer perfiles de todos los contactos y el detalle de los últimos mensajes en lote (sin N+1)
        const userPlaceholders = userIds.map(() => '?').join(',');
        const lowerUserIds = userIds.map(id => id.toLowerCase());

        const usersPromise = db.prepare(`
          SELECT
            u.id,
            u.email,
            COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.nombre_completo, ''), NULLIF(u.name, ''), 'Sintonizador') AS name,
            COALESCE(u.avatar_url, u.image) AS image,
            p.sign, p.element, p.life_path_number, p.archetype, p.photos
          FROM users u
          LEFT JOIN astral_profiles p ON p.user_id = u.id
          WHERE u.id IN (${userPlaceholders})
             OR (u.email IS NOT NULL AND LOWER(u.email) IN (${userPlaceholders}))
        `).bind(...userIds, ...lowerUserIds).all();

        const lastMsgsPromise = lastMsgIds.length > 0
          ? db.prepare(`
              SELECT id, sender_id, receiver_id, content, is_read, created_at
              FROM messages
              WHERE id IN (${lastMsgIds.map(() => '?').join(',')})
            `).bind(...lastMsgIds).all().catch(() => ({ results: [] }))
          : Promise.resolve({ results: [] });

        const [usersResult, lastMsgsResult] = await Promise.all([usersPromise, lastMsgsPromise]);

        const lastMsgById = new Map((lastMsgsResult.results || []).map(m => [m.id, m]));
        const userByIdOrEmail = new Map();
        for (const u of (usersResult.results || [])) {
          userByIdOrEmail.set(u.id, u);
          if (u.email) userByIdOrEmail.set(u.email.toLowerCase(), u);
        }

        // Consolidar por usuario canónico para evitar duplicados si algún mensaje usó email y otro usó id
        const consolidated = new Map();

        for (const rawOtherId of userIds) {
          const other = userByIdOrEmail.get(rawOtherId) || userByIdOrEmail.get(rawOtherId.toLowerCase());
          if (!other) continue;

          const canonicalOtherId = other.id;
          const summary = msgSummaryMap.get(rawOtherId);
          const lastMsg = summary?.lastMsgId ? lastMsgById.get(summary.lastMsgId) : null;
          const unreadCount = summary?.unreadCount || 0;

          const existing = consolidated.get(canonicalOtherId);
          if (existing) {
            existing.unreadCount += unreadCount;
            if (lastMsg && (!existing.lastMessageDate || new Date(lastMsg.created_at) > new Date(existing.lastMessageDate))) {
              existing.lastMessage = lastMsg.content;
              existing.lastMessageDate = lastMsg.created_at;
              existing.lastMessageIsRead = Boolean(lastMsg.is_read);
              existing.isSelfSender = lastMsg.sender_id === myId || lastMsg.sender_id === myRawId;
              existing.isNewMatch = false;
            }
            continue;
          }

          const affinityScore = (myProfile && other.sign)
            ? calculateResonance(myProfile, {
                element: other.element,
                lifePath: other.life_path_number,
                archetype: other.archetype
              })
            : 91;

          consolidated.set(canonicalOtherId, {
            id: canonicalOtherId,
            name: other.name || 'Sintonizador Cósmico',
            image: resolveAstralImage(other, 'avatar'),
            sign: other.sign ?? 'Cosmos',
            element: other.element ?? 'Éter',
            path: other.life_path_number ?? '∞',
            affinity: `${affinityScore}%`,
            unreadCount,
            lastMessage: lastMsg ? lastMsg.content : null,
            lastMessageDate: lastMsg ? lastMsg.created_at : null,
            lastMessageIsRead: lastMsg ? Boolean(lastMsg.is_read) : true,
            isSelfSender: lastMsg ? (lastMsg.sender_id === myId || lastMsg.sender_id === myRawId) : false,
            isNewMatch: !lastMsg
          });
        }

        resultVinculos = Array.from(consolidated.values());

        // Ordenar: no leídos / mensajes recientes primero, luego nuevos matches
        resultVinculos.sort((a, b) => {
          if (a.lastMessageDate && b.lastMessageDate) {
            return new Date(b.lastMessageDate) - new Date(a.lastMessageDate);
          }
          if (a.lastMessageDate) return -1;
          if (b.lastMessageDate) return 1;
          return 0;
        });
      }
    } catch (err) {
      console.error("Error en /api/vinculos:", err);
    }
  } else {
    // Fallback desarrollo local sin D1
    try {
      const { devStore } = await import('../../../lib/dev-store');
      const relatedMsgs = (devStore.messages || []).filter(m =>
        m.sender_id === myId || m.sender_id === myRawId ||
        m.receiver_id === myId || m.receiver_id === myRawId
      );
      const relatedMatches = (devStore.resonances || []).filter(r =>
        r.user_a_id === myId || r.user_a_id === myRawId ||
        r.user_b_id === myId || r.user_b_id === myRawId
      );

      const otherUserIds = Array.from(new Set([
        ...relatedMsgs.map(m => (m.sender_id === myId || m.sender_id === myRawId) ? m.receiver_id : m.sender_id),
        ...relatedMatches.map(r => (r.user_a_id === myId || r.user_a_id === myRawId) ? r.user_b_id : r.user_a_id)
      ])).filter(id => id && !isExcludedSystemId(id));

      for (const otherId of otherUserIds) {
        const msgs = relatedMsgs.filter(m =>
          (m.sender_id === otherId && (m.receiver_id === myId || m.receiver_id === myRawId)) ||
          ((m.sender_id === myId || m.sender_id === myRawId) && m.receiver_id === otherId)
        );
        const lastMsg = msgs[msgs.length - 1];
        const unreadCount = msgs.filter(
          m => m.sender_id === otherId && !m.is_read
        ).length;
        const devName = otherId.replace(/^tuner_/, '').replace(/_/g, ' ');

        resultVinculos.push({
          id: otherId,
          name: devName,
          image: getAstralAvatarDataUri({ name: devName, sign: 'Cosmos', element: 'Éter', variant: 'avatar' }),
          sign: 'Cosmos',
          element: 'Éter',
          path: '∞',
          affinity: '92%',
          unreadCount,
          lastMessage: lastMsg ? lastMsg.content : null,
          lastMessageDate: lastMsg ? lastMsg.created_at : null,
          lastMessageIsRead: lastMsg ? Boolean(lastMsg.is_read) : true,
          isSelfSender: lastMsg ? (lastMsg.sender_id === myId || lastMsg.sender_id === myRawId) : false,
          isNewMatch: !lastMsg
        });
      }
    } catch (devErr) {
      console.error('[DEV VINCULOS ERROR]:', devErr);
    }
  }

  return NextResponse.json(resultVinculos);
}

export async function POST(request) {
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

  const { recipientId, content } = body;
  if (!recipientId) {
    return NextResponse.json({ error: "recipientId requerido" }, { status: 400 });
  }

  const db = await getDB();
  const rawId = resolveUserId(token);

  if (db) {
    try {
      await ensureDatabaseSchema(db);
      const myCanonicalId = await resolveCanonicalUserId(db, token);
      const myId = myCanonicalId || rawId;

      const existingRes = await db.prepare(`
        SELECT id FROM resonances
        WHERE (user_a_id IN (?, ?) AND user_b_id IN (?, ?)) 
           OR (user_a_id IN (?, ?) AND user_b_id IN (?, ?))
      `).bind(myId, rawId, recipientId, recipientId, recipientId, recipientId, myId, rawId).first();

      if (!existingRes) {
        await db.prepare(`
          INSERT INTO resonances (user_a_id, user_b_id, score)
          VALUES (?, ?, ?)
        `).bind(myId, recipientId, 95).run();
      }

      await db.prepare(`
        DELETE FROM interactions WHERE user_id IN (?, ?) AND target_id = ?
      `).bind(myId, rawId, recipientId).run().catch(() => {});

      await db.prepare(`
        INSERT INTO interactions (user_id, target_id, type)
        VALUES (?, ?, 'like')
      `).bind(myId, recipientId).run().catch(() => {});

      if (content) {
        await db.prepare(`
          INSERT INTO messages (sender_id, receiver_id, content, is_read)
          VALUES (?, ?, ?, 0)
        `).bind(myId, recipientId, content).run().catch(() => {});
      }

      return NextResponse.json({ success: true, isMatch: true });
    } catch (err) {
      console.error("Error al persistir vínculo en POST /api/vinculos:", err);
      return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
  }

  return NextResponse.json({ success: true, mock: true });
}
