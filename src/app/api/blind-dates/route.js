import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB } from '../../../lib/cloudflare';
import { calculateFullCompatibility } from '../../../lib/astrology';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { getBlockedUserIds } from '../../../lib/blocks';
import { resolveAstralImage } from '../../../lib/astral-avatar';
import { sendNotification } from '../../../lib/push-notifications';

export const runtime = 'edge';

async function loadMyProfile(db, activeId, rawId, myEmail) {
  return (await db.prepare(`
    SELECT p.*, COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.name, ''), 'Sintonizador') AS user_name
    FROM astral_profiles p
    LEFT JOIN users u ON u.id = p.user_id
    WHERE p.user_id = ? OR p.user_id = ?
       OR p.user_id IN (SELECT id FROM users WHERE LOWER(email) = LOWER(?))
  `).bind(activeId, rawId, myEmail).first().catch(() => null));
}

async function formatSessionPayload(db, row, myId, myRawId) {
  const isUserA = row.user_a_id === myId || row.user_a_id === myRawId;
  const partnerId = isUserA ? row.user_b_id : row.user_a_id;
  const userRevealed = isUserA ? Boolean(row.user_a_revealed) : Boolean(row.user_b_revealed);
  const partnerRevealed = isUserA ? Boolean(row.user_b_revealed) : Boolean(row.user_a_revealed);
  const isFullyRevealed = userRevealed && partnerRevealed;

  const [partnerRow, msgRows] = await Promise.all([
    db.prepare(`
      SELECT
        u.id AS user_id,
        COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.nombre_completo, ''), NULLIF(u.name, ''), 'Sintonizador') AS name,
        COALESCE(u.avatar_url, u.image) AS image,
        COALESCE(NULLIF(u.fecha_nacimiento, ''), p.birth_date, '1998-07-15') AS birth_date,
        COALESCE(p.sign, 'Cosmos') AS sign,
        COALESCE(p.element, 'Éter') AS element,
        COALESCE(p.life_path_number, 9) AS life_path_number,
        COALESCE(p.archetype, 'El Explorador') AS archetype,
        COALESCE(p.bio, '') AS bio,
        COALESCE(p.intent, 'Citas y Pareja') AS intent,
        COALESCE(p.photos, '[]') AS photos,
        COALESCE(p.interests, '[]') AS interests
      FROM users u
      LEFT JOIN astral_profiles p ON p.user_id = u.id
      WHERE u.id = ?
    `).bind(partnerId).first(),
    db.prepare(`
      SELECT id, sender_id, content, created_at
      FROM blind_date_messages
      WHERE session_id = ?
      ORDER BY id ASC
      LIMIT 150
    `).bind(row.id).all().catch(() => ({ results: [] }))
  ]);

  let age = null;
  if (partnerRow?.birth_date && partnerRow.birth_date.length >= 4) {
    const birthYear = parseInt(partnerRow.birth_date.slice(0, 4), 10);
    if (!Number.isNaN(birthYear) && birthYear > 1920 && birthYear < 2015) {
      age = Math.max(18, new Date().getFullYear() - birthYear);
    }
  }

  let interests = [];
  try {
    interests = typeof partnerRow?.interests === 'string' ? JSON.parse(partnerRow.interests) : (partnerRow?.interests || []);
  } catch {}
  if (!Array.isArray(interests)) interests = [];

  // Privacidad real: NO exponer nombre ni foto reales hasta que AMBOS pulsen Revelar
  const firstInitial = partnerRow?.name ? `${partnerRow.name.trim()[0]?.toUpperCase()}.` : 'A.';
  const realImage = partnerRow ? resolveAstralImage(partnerRow, 'avatar') : null;

  return {
    id: row.id,
    status: row.status,
    userRevealed,
    partnerRevealed,
    isFullyRevealed,
    createdAt: row.created_at,
    partner: {
      id: partnerId,
      name: isFullyRevealed ? (partnerRow?.name || 'Sintonizador') : `Alma ${firstInitial}`,
      image: isFullyRevealed ? realImage : null,
      sign: partnerRow?.sign || 'Cosmos',
      element: partnerRow?.element || 'Éter',
      age,
      affinity: `${row.compatibility_score || 75}%`,
      affinityScore: Number(row.compatibility_score || 75),
      compatibilityReason: row.compatibility_reason || 'Conexión astral en exploración',
      archetype: partnerRow?.archetype || 'Explorador',
      path: partnerRow?.life_path_number || 9,
      intent: partnerRow?.intent || 'Citas y Pareja',
      bio: partnerRow?.bio || '',
      interests: interests.slice(0, 5)
    },
    messages: (msgRows?.results || []).map((m) => ({
      id: m.id,
      sender: (m.sender_id === myId || m.sender_id === myRawId) ? 'user' : 'partner',
      text: m.content,
      createdAt: m.created_at
    }))
  };
}

async function findOptInCandidate(db, activeId, rawId, myEmail, myProfile) {
  const [matchesRows, blockedIds, activeSessionsRows] = await Promise.all([
    db.prepare(`
      SELECT CASE WHEN user_a_id IN (?, ?) THEN user_b_id ELSE user_a_id END AS other_id
      FROM resonances
      WHERE user_a_id IN (?, ?) OR user_b_id IN (?, ?)
    `).bind(activeId, rawId, activeId, rawId, activeId, rawId).all().catch(() => ({ results: [] })),
    getBlockedUserIds(db, activeId, rawId),
    db.prepare(`
      SELECT CASE WHEN user_a_id IN (?, ?) THEN user_b_id ELSE user_a_id END AS other_id
      FROM blind_date_sessions
      WHERE (user_a_id IN (?, ?) OR user_b_id IN (?, ?)) AND status IN ('active', 'matched')
    `).bind(activeId, rawId, activeId, rawId, activeId, rawId).all().catch(() => ({ results: [] }))
  ]);

  const matchedIds = new Set([
    ...(matchesRows?.results || []).map((r) => r.other_id).filter(Boolean),
    ...(activeSessionsRows?.results || []).map((r) => r.other_id).filter(Boolean)
  ]);

  // SOLO usuarios que activaron explícitamente blind_date_opt_in = 1
  const dbOthers = await db.prepare(`
    SELECT
      u.id AS user_id,
      COALESCE(p.sign, 'Cosmos') AS sign,
      COALESCE(p.element, 'Éter') AS element,
      COALESCE(p.life_path_number, 9) AS life_path_number,
      COALESCE(p.archetype, 'El Explorador') AS archetype,
      COALESCE(p.intent, 'Citas y Pareja') AS intent,
      COALESCE(p.gender, '') AS gender,
      COALESCE(p.seeking, 'todos') AS seeking,
      COALESCE(p.interests, '[]') AS interests
    FROM users u
    INNER JOIN astral_profiles p ON p.user_id = u.id
    WHERE u.id NOT IN (?, ?)
      AND (u.email IS NULL OR LOWER(u.email) != LOWER(?))
      AND COALESCE(p.blind_date_opt_in, 0) = 1
      AND COALESCE(u.status, 'active') = 'active'
      AND COALESCE(u.is_ghost_mode, p.is_ghost_mode, 0) = 0
      AND u.id NOT LIKE 'candidate_%'
      AND u.id NOT LIKE 'guide_%'
      AND u.id != 'zodia_bot'
      AND u.id != 'zodia_oficial'
    LIMIT 40
  `).bind(activeId, rawId, myEmail).all();

  const myGender = String(myProfile?.gender || '').toLowerCase();
  const mySeeking = String(myProfile?.seeking || 'todos').toLowerCase();

  const eligible = (dbOthers?.results || []).filter((o) => {
    if (matchedIds.has(o.user_id) || blockedIds.has(o.user_id)) return false;
    const g = String(o.gender || '').toLowerCase();
    const s = String(o.seeking || 'todos').toLowerCase();
    if (mySeeking === 'mujeres' && g && g !== 'mujer') return false;
    if (mySeeking === 'hombres' && g && g !== 'hombre') return false;
    if (s === 'mujeres' && myGender && myGender !== 'mujer') return false;
    if (s === 'hombres' && myGender && myGender !== 'hombre') return false;
    return true;
  });

  if (eligible.length === 0) return null;

  const scored = eligible.map((o) => {
    const compat = calculateFullCompatibility(myProfile || { element: 'Éter' }, {
      element: o.element,
      life_path_number: o.life_path_number,
      archetype: o.archetype,
      interests: o.interests,
      intent: o.intent
    });
    return { userId: o.user_id, compat };
  }).sort((a, b) => b.compat.score - a.compat.score);

  const pool = scored.slice(0, Math.min(5, scored.length));
  return pool[Math.floor(Math.random() * pool.length)];
}

export async function GET(request) {
  const token = await getAuthUser(request);
  if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const db = await getDB();
  if (!db) {
    return NextResponse.json({ optedIn: false, session: null, waitingCount: 0, noAvailableUsers: true });
  }

  try {
    await ensureDatabaseSchema(db);
    const rawId = resolveUserId(token);
    const myEmail = token.email ? token.email.toLowerCase().trim() : '';
    const activeId = (await resolveCanonicalUserId(db, token)) || rawId;

    const myProfile = await loadMyProfile(db, activeId, rawId, myEmail);
    const optedIn = Boolean(myProfile?.blind_date_opt_in);

    // Buscar sesión activa existente en D1 (prioriza active sobre matched reciente)
    const existing = await db.prepare(`
      SELECT * FROM blind_date_sessions
      WHERE (user_a_id IN (?, ?) OR user_b_id IN (?, ?)) AND status IN ('active', 'matched')
      ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, created_at DESC
      LIMIT 1
    `).bind(activeId, rawId, activeId, rawId).first().catch(() => null);

    if (existing) {
      const formatted = await formatSessionPayload(db, existing, activeId, rawId);
      return NextResponse.json({ optedIn, session: formatted, noAvailableUsers: false });
    }

    const optInCountRow = await db.prepare(`
      SELECT COUNT(*) AS cnt FROM astral_profiles p
      INNER JOIN users u ON u.id = p.user_id
      WHERE COALESCE(p.blind_date_opt_in, 0) = 1
        AND u.id NOT IN (?, ?)
        AND COALESCE(u.status, 'active') = 'active'
    `).bind(activeId, rawId).first().catch(() => ({ cnt: 0 }));

    return NextResponse.json({
      optedIn,
      session: null,
      waitingCount: Number(optInCountRow?.cnt || 0),
      noAvailableUsers: Number(optInCountRow?.cnt || 0) === 0
    });
  } catch (err) {
    console.error('[GET /api/blind-dates] Error:', err);
    return NextResponse.json({ optedIn: false, session: null, noAvailableUsers: true });
  }
}

export async function POST(request) {
  const token = await getAuthUser(request);
  if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const db = await getDB();
  if (!db) return NextResponse.json({ error: 'D1 no disponible.' }, { status: 503 });

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload inválido' }, { status: 400 });
  }

  const { action, sessionId, content } = body;
  await ensureDatabaseSchema(db);
  const rawId = resolveUserId(token);
  const myEmail = token.email ? token.email.toLowerCase().trim() : '';
  const activeId = (await resolveCanonicalUserId(db, token)) || rawId;

  try {
    if (action === 'opt_in' || action === 'opt_out') {
      const val = action === 'opt_in' ? 1 : 0;
      await db.prepare(`UPDATE astral_profiles SET blind_date_opt_in = ? WHERE user_id IN (?, ?)`)
        .bind(val, activeId, rawId).run();
      return NextResponse.json({ success: true, optedIn: Boolean(val) });
    }

    const myProfile = await loadMyProfile(db, activeId, rawId, myEmail);

    if (action === 'start_new') {
      if (!myProfile?.blind_date_opt_in) {
        return NextResponse.json({ error: 'Activa primero tu disponibilidad para Cita a Ciegas.' }, { status: 403 });
      }
      const match = await findOptInCandidate(db, activeId, rawId, myEmail, myProfile);
      if (!match) {
        return NextResponse.json({
          session: null,
          noAvailableUsers: true,
          message: 'Aún no hay otra persona disponible en Cita a Ciegas en este momento.'
        });
      }

      const newId = `blind_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await db.prepare(`
        INSERT INTO blind_date_sessions (id, user_a_id, user_b_id, status, compatibility_score, compatibility_reason)
        VALUES (?, ?, ?, 'active', ?, ?)
      `).bind(newId, activeId, match.userId, match.compat.score, match.compat.reason).run();

      await sendNotification({
        db,
        userId: match.userId,
        title: '🔮 Nueva Cita a Ciegas Astral',
        body: `Tienes una conexión misteriosa (${match.compat.percent}) esperando en Citas.`,
        url: '/zodia/dashboard?tab=eter',
        type: 'like'
      }).catch(() => {});

      const created = await db.prepare(`SELECT * FROM blind_date_sessions WHERE id = ?`).bind(newId).first();
      const formatted = await formatSessionPayload(db, created, activeId, rawId);
      return NextResponse.json({ session: formatted });
    }

    if (!sessionId) {
      return NextResponse.json({ error: 'sessionId requerido' }, { status: 400 });
    }

    const sessionRow = await db.prepare(`
      SELECT * FROM blind_date_sessions
      WHERE id = ? AND (user_a_id IN (?, ?) OR user_b_id IN (?, ?))
    `).bind(sessionId, activeId, rawId, activeId, rawId).first();

    if (!sessionRow) {
      return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
    }

    const isUserA = sessionRow.user_a_id === activeId || sessionRow.user_a_id === rawId;
    const partnerId = isUserA ? sessionRow.user_b_id : sessionRow.user_a_id;

    if (action === 'send_message') {
      const clean = String(content || '').trim().slice(0, 400);
      if (!clean) return NextResponse.json({ error: 'Mensaje vacío' }, { status: 400 });

      await db.prepare(`
        INSERT INTO blind_date_messages (session_id, sender_id, content)
        VALUES (?, ?, ?)
      `).bind(sessionId, activeId, clean).run();

      await sendNotification({
        db,
        userId: partnerId,
        title: '🔮 Mensaje en tu Cita a Ciegas',
        body: clean.slice(0, 70),
        url: '/zodia/dashboard?tab=eter',
        type: 'message'
      }).catch(() => {});

      const refreshed = await db.prepare(`SELECT * FROM blind_date_sessions WHERE id = ?`).bind(sessionId).first();
      return NextResponse.json({ session: await formatSessionPayload(db, refreshed, activeId, rawId) });
    }

    if (action === 'reveal') {
      const field = isUserA ? 'user_a_revealed' : 'user_b_revealed';
      await db.prepare(`UPDATE blind_date_sessions SET ${field} = 1 WHERE id = ?`).bind(sessionId).run();

      const updated = await db.prepare(`SELECT * FROM blind_date_sessions WHERE id = ?`).bind(sessionId).first();
      const bothRevealed = Boolean(updated.user_a_revealed && updated.user_b_revealed);

      if (bothRevealed && updated.status !== 'matched') {
        await db.prepare(`UPDATE blind_date_sessions SET status = 'matched' WHERE id = ?`).bind(sessionId).run();

        const existingRes = await db.prepare(`
          SELECT id FROM resonances
          WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)
        `).bind(updated.user_a_id, updated.user_b_id, updated.user_b_id, updated.user_a_id).first();

        if (!existingRes) {
          await db.prepare(`
            INSERT INTO resonances (user_a_id, user_b_id, score)
            VALUES (?, ?, ?)
          `).bind(updated.user_a_id, updated.user_b_id, updated.compatibility_score || 80).run();
        }

        for (const uid of [updated.user_a_id, updated.user_b_id]) {
          await sendNotification({
            db,
            userId: uid,
            title: '✨ ¡Revelación Mutua!',
            body: 'Ambos aceptaron revelarse en la Cita a Ciegas. ¡Ya son Match!',
            url: '/zodia/dashboard?tab=vinculos',
            type: 'match'
          }).catch(() => {});
        }
      } else if (!bothRevealed) {
        await sendNotification({
          db,
          userId: partnerId,
          title: '✨ Tu Cita a Ciegas quiere revelarse',
          body: 'Entra para decidir si también revelas tu identidad.',
          url: '/zodia/dashboard?tab=eter',
          type: 'like'
        }).catch(() => {});
      }

      const finalRow = await db.prepare(`SELECT * FROM blind_date_sessions WHERE id = ?`).bind(sessionId).first();
      return NextResponse.json({
        success: true,
        isFullyRevealed: bothRevealed,
        session: await formatSessionPayload(db, finalRow, activeId, rawId)
      });
    }

    if (action === 'leave') {
      await db.prepare(`UPDATE blind_date_sessions SET status = 'closed' WHERE id = ?`).bind(sessionId).run();
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });
  } catch (err) {
    console.error('[POST /api/blind-dates] Error:', err);
    return NextResponse.json({ error: 'Error procesando Cita a Ciegas.' }, { status: 500 });
  }
}
