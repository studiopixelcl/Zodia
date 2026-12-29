import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB } from '../../../lib/cloudflare';
import { calculateResonance } from '../../../lib/astrology';
import { resolveAstralImage, extractRealPhotos, getAstralAvatarDataUri } from '../../../lib/astral-avatar';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { getBlockedUserIds, isPairBlocked } from '../../../lib/blocks';

export const runtime = 'edge';

function isExcludedSystemId(id) {
  if (!id || typeof id !== 'string') return true;
  return (
    id.startsWith('candidate_') ||
    id.startsWith('guide_') ||
    id === 'zodia_bot'
  );
}

function parseUtcMs(raw) {
  if (!raw) return 0;
  const s = String(raw).trim();
  if (!s) return 0;
  let normalized = s;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
    normalized = s.replace(' ', 'T') + 'Z';
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
    normalized = s + 'Z';
  }
  const ms = new Date(normalized).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function calculateAgeFromBirthDate(birthDateStr) {
  if (!birthDateStr || typeof birthDateStr !== 'string') return null;
  const parts = birthDateStr.trim().split(/[-/]/);
  let year, month, day;
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      year = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
      day = parseInt(parts[2], 10);
    } else if (parts[2].length === 4) {
      day = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
      year = parseInt(parts[2], 10);
    }
  }
  if (!year || !month || !day) return null;
  const now = new Date();
  let age = now.getFullYear() - year;
  const mDiff = (now.getMonth() + 1) - month;
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < day)) {
    age--;
  }
  return age >= 18 && age <= 110 ? age : null;
}

function parseInterestsList(rawInterests) {
  if (Array.isArray(rawInterests)) return rawInterests.filter(Boolean);
  if (typeof rawInterests === 'string' && rawInterests.trim()) {
    if (rawInterests.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(rawInterests);
        if (Array.isArray(parsed)) return parsed.filter(Boolean);
      } catch {}
    }
    return rawInterests.split(',').map(s => s.trim()).filter(Boolean);
  }
  return [];
}

function buildEnrichedCounterpart(other, myProfile, extra = {}) {
  const affinityScore = (myProfile && other.sign)
    ? calculateResonance(myProfile, {
        element: other.element,
        lifePath: other.life_path_number,
        archetype: other.archetype,
        interests: parseInterestsList(other.interests)
      })
    : 91;

  const birthDate = other.birth_date || other.fecha_nacimiento || null;
  const realPhotos = extractRealPhotos(other.photos, other.image);

  return {
    id: other.id,
    name: other.name || 'Sintonizador Cósmico',
    image: resolveAstralImage(other, 'avatar'),
    photos: realPhotos,
    video_url: other.video_url || null,
    sign: other.sign ?? 'Cosmos',
    element: other.element ?? 'Éter',
    path: other.life_path_number ?? '∞',
    life_path_number: other.life_path_number ?? null,
    archetype: other.archetype || 'Explorador Cósmico',
    luz: other.luz || '',
    sombra: other.sombra || '',
    bio: other.bio || '',
    intent: other.intent || '',
    location: other.location || '',
    interests: parseInterestsList(other.interests),
    birth_date: birthDate,
    age: calculateAgeFromBirthDate(birthDate),
    is_verified: Boolean(other.user_verified || other.profile_verified),
    affinity: `${affinityScore}%`,
    affinityNumber: affinityScore,
    ...extra
  };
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

  // ── MODO 1: CONSULTA PUNTUAL DE UN PERFIL PARA ABRIR CHAT O VER PERFIL (?userId=...) ──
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
            u.fecha_nacimiento,
            u.is_verified AS user_verified,
            p.birth_date, p.sign, p.element, p.life_path_number, p.archetype,
            p.luz, p.sombra, p.bio, p.intent, p.location, p.photos, p.video_url, p.interests,
            p.is_verified AS profile_verified
          FROM users u
          LEFT JOIN astral_profiles p ON p.user_id = u.id
          WHERE u.id = ? OR (u.email IS NOT NULL AND LOWER(u.email) = LOWER(?))
        `).bind(singleUserId, singleUserId.toLowerCase()).first();

        if (other) {
          if (await isPairBlocked(db, myId, other.id, myRawId, singleUserId)) {
            return NextResponse.json({ error: "Perfil no disponible." }, { status: 403 });
          }
          return NextResponse.json({
            user: buildEnrichedCounterpart(other, myProfile, {
              unreadCount: 0,
              lastMessage: null,
              lastMessageDate: null,
              lastMessageIsRead: true,
              isSelfSender: false,
              isNewMatch: true
            })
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
        photos: [],
        sign: 'Cosmos',
        element: 'Éter',
        path: '∞',
        archetype: 'Explorador Cósmico',
        interests: [],
        affinity: '90%',
        affinityNumber: 90,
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

      const blockedIds = await getBlockedUserIds(db, myId, myRawId);
      const userIds = Array.from(rawConnectedIds).filter(
        id => id && id !== myId && id !== myRawId && !isExcludedSystemId(id) && !blockedIds.has(id)
      );

      if (userIds.length > 0) {
        const userPlaceholders = userIds.map(() => '?').join(',');
        const lowerUserIds = userIds.map(id => id.toLowerCase());

        const usersPromise = db.prepare(`
          SELECT
            u.id,
            u.email,
            COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.nombre_completo, ''), NULLIF(u.name, ''), 'Sintonizador') AS name,
            COALESCE(u.avatar_url, u.image) AS image,
            u.fecha_nacimiento,
            u.is_verified AS user_verified,
            p.birth_date, p.sign, p.element, p.life_path_number, p.archetype,
            p.luz, p.sombra, p.bio, p.intent, p.location, p.photos, p.video_url, p.interests,
            p.is_verified AS profile_verified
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
            if (lastMsg && (!existing.lastMessageDate || parseUtcMs(lastMsg.created_at) > parseUtcMs(existing.lastMessageDate))) {
              existing.lastMessage = lastMsg.content;
              existing.lastMessageDate = lastMsg.created_at;
              existing.lastMessageIsRead = Boolean(lastMsg.is_read);
              existing.isSelfSender = lastMsg.sender_id === myId || lastMsg.sender_id === myRawId;
              existing.isNewMatch = false;
            }
            continue;
          }

          consolidated.set(canonicalOtherId, buildEnrichedCounterpart(other, myProfile, {
            unreadCount,
            lastMessage: lastMsg ? lastMsg.content : null,
            lastMessageDate: lastMsg ? lastMsg.created_at : null,
            lastMessageIsRead: lastMsg ? Boolean(lastMsg.is_read) : true,
            isSelfSender: lastMsg ? (lastMsg.sender_id === myId || lastMsg.sender_id === myRawId) : false,
            isNewMatch: !lastMsg
          }));
        }

        resultVinculos = Array.from(consolidated.values());

        resultVinculos.sort((a, b) => {
          if (a.lastMessageDate && b.lastMessageDate) {
            return parseUtcMs(b.lastMessageDate) - parseUtcMs(a.lastMessageDate);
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
          photos: [],
          sign: 'Cosmos',
          element: 'Éter',
          path: '∞',
          archetype: 'Explorador Cósmico',
          interests: [],
          affinity: '92%',
          affinityNumber: 92,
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

export async function DELETE(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const targetUserId = searchParams.get('targetUserId')?.trim();
  const shouldBlock = searchParams.get('block') === '1' || searchParams.get('block') === 'true';

  if (!targetUserId) {
    return NextResponse.json({ error: "targetUserId requerido" }, { status: 400 });
  }

  const db = await getDB();
  const myRawId = resolveUserId(token);

  if (!db) {
    try {
      const { devStore } = await import('../../../lib/dev-store');
      devStore.resonances = (devStore.resonances || []).filter(r =>
        !((r.user_a_id === myRawId && r.user_b_id === targetUserId) || (r.user_a_id === targetUserId && r.user_b_id === myRawId))
      );
      devStore.messages = (devStore.messages || []).filter(m =>
        !((m.sender_id === myRawId && m.receiver_id === targetUserId) || (m.sender_id === targetUserId && m.receiver_id === myRawId))
      );
    } catch {}
    return NextResponse.json({ success: true, blocked: shouldBlock });
  }

  try {
    await ensureDatabaseSchema(db);
    const myCanonicalId = await resolveCanonicalUserId(db, token);
    const myId = myCanonicalId || myRawId;

    let otherCanonicalId = targetUserId;
    const otherUser = await db.prepare(
      "SELECT id FROM users WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))"
    ).bind(targetUserId, targetUserId.toLowerCase()).first().catch(() => null);
    if (otherUser?.id) otherCanonicalId = otherUser.id;

    // 1. Eliminar vínculo (resonances) y conversación (messages) entre ambos
    await db.batch([
      db.prepare(`
        DELETE FROM resonances
        WHERE (user_a_id IN (?, ?) AND user_b_id IN (?, ?))
           OR (user_a_id IN (?, ?) AND user_b_id IN (?, ?))
      `).bind(
        myId, myRawId, otherCanonicalId, targetUserId,
        otherCanonicalId, targetUserId, myId, myRawId
      ),
      db.prepare(`
        DELETE FROM messages
        WHERE (sender_id IN (?, ?) AND receiver_id IN (?, ?))
           OR (sender_id IN (?, ?) AND receiver_id IN (?, ?))
      `).bind(
        myId, myRawId, otherCanonicalId, targetUserId,
        otherCanonicalId, targetUserId, myId, myRawId
      ),
      db.prepare(`
        DELETE FROM interactions
        WHERE user_id IN (?, ?) AND target_id IN (?, ?)
      `).bind(myId, myRawId, otherCanonicalId, targetUserId)
    ]);

    // 2. Si se solicitó bloqueo, dejar interacción 'pass' para que no reaparezca en Éter
    if (shouldBlock) {
      await db.prepare(`
        INSERT INTO interactions (user_id, target_id, type)
        VALUES (?, ?, 'pass')
      `).bind(myId, otherCanonicalId).run().catch(() => {});

      await db.prepare(`
        DELETE FROM interactions
        WHERE user_id IN (?, ?) AND target_id IN (?, ?)
      `).bind(otherCanonicalId, targetUserId, myId, myRawId).run().catch(() => {});
    }

    return NextResponse.json({ success: true, blocked: shouldBlock });
  } catch (err) {
    console.error("Error en DELETE /api/vinculos:", err);
    return NextResponse.json({ error: "No se pudo eliminar el vínculo." }, { status: 500 });
  }
}
