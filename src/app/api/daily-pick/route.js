import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB } from '../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { getBlockedUserIds } from '../../../lib/blocks';
import { calculateFullCompatibility } from '../../../lib/astrology';
import { extractRealPhotos, getAstralAvatarDataUri } from '../../../lib/astral-avatar';
import { formatActivityStatus, parseAstralPrompts } from '../../../lib/dating';

export const runtime = 'edge';

const DAILY_QUOTES = [
  'Hoy las constelaciones abren una conversación que puede sorprenderte.',
  'La química genuina comienza cuando alguien entiende tu ritmo.',
  'Un saludo honesto vale más que mil swipes automáticos.',
  'Tu elemento encuentra espejo hoy en una energía inesperada.',
  'Las mejores coincidencias se sienten livianas desde el primer mensaje.'
];

function deterministicHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * GET /api/daily-pick
 * Retorna el "Destino del Día": 1 perfil real de máxima sintonía, determinístico por día UTC.
 */
export async function GET(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const db = await getDB();
  const dateKey = new Date().toISOString().slice(0, 10);
  if (!db) {
    return NextResponse.json({ pick: null, dateKey, empty: true });
  }

  try {
    await ensureDatabaseSchema(db);
    const rawMyId = resolveUserId(token);
    const myEmail = token.email ? token.email.toLowerCase().trim() : '';
    const activeMyId = (await resolveCanonicalUserId(db, token)) || rawMyId;

    const [myProfile, matchesRows, swipesRows, blockedIds] = await Promise.all([
      db.prepare(`
        SELECT p.* FROM astral_profiles p
        WHERE p.user_id = ? OR p.user_id = ?
           OR p.user_id IN (SELECT id FROM users WHERE LOWER(email) = LOWER(?))
      `).bind(activeMyId, rawMyId, myEmail).first().catch(() => null),
      db.prepare(`
        SELECT CASE WHEN user_a_id IN (?, ?) THEN user_b_id ELSE user_a_id END AS other_id
        FROM resonances
        WHERE user_a_id IN (?, ?) OR user_b_id IN (?, ?)
      `).bind(activeMyId, rawMyId, activeMyId, rawMyId, activeMyId, rawMyId).all().catch(() => ({ results: [] })),
      db.prepare(`SELECT target_id FROM interactions WHERE user_id IN (?, ?)`).bind(activeMyId, rawMyId).all().catch(() => ({ results: [] })),
      getBlockedUserIds(db, activeMyId, rawMyId)
    ]);

    const excludedIds = new Set([
      ...(matchesRows?.results || []).map((r) => r.other_id).filter(Boolean),
      ...(swipesRows?.results || []).map((r) => r.target_id).filter(Boolean),
      ...Array.from(blockedIds)
    ]);

    const dbOthers = await db.prepare(`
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
        COALESCE(p.location, '') AS location,
        COALESCE(p.city, '') AS city,
        COALESCE(p.gender, '') AS gender,
        COALESCE(p.seeking, 'todos') AS seeking,
        COALESCE(p.prompts, '[]') AS prompts,
        u.last_seen_at AS last_seen_at,
        COALESCE(p.photos, '[]') AS photos,
        COALESCE(p.interests, '[]') AS interests,
        COALESCE(u.is_verified, p.is_verified, 0) AS is_verified
      FROM users u
      LEFT JOIN astral_profiles p ON p.user_id = u.id
      WHERE u.id NOT IN (?, ?)
        AND (u.email IS NULL OR LOWER(u.email) != LOWER(?))
        AND u.id NOT LIKE 'candidate_%'
        AND u.id NOT LIKE 'guide_%'
        AND u.id != 'zodia_bot'
        AND u.id != 'zodia_oficial'
        AND u.id != 'admin_zodia'
        AND (u.email IS NULL OR u.email NOT LIKE '%@zodia.eter')
        AND COALESCE(u.status, 'active') = 'active'
        AND COALESCE(u.is_ghost_mode, p.is_ghost_mode, 0) = 0
      LIMIT 60
    `).bind(activeMyId, rawMyId, myEmail).all();

    const myGender = String(myProfile?.gender || '').toLowerCase();
    const mySeeking = String(myProfile?.seeking || 'todos').toLowerCase();

    const scored = (dbOthers?.results || [])
      .filter((o) => {
        if (excludedIds.has(o.user_id)) return false;
        const g = String(o.gender || '').toLowerCase();
        const s = String(o.seeking || 'todos').toLowerCase();
        if (mySeeking === 'mujeres' && g && g !== 'mujer') return false;
        if (mySeeking === 'hombres' && g && g !== 'hombre') return false;
        if (s === 'mujeres' && myGender && myGender !== 'mujer') return false;
        if (s === 'hombres' && myGender && myGender !== 'hombre') return false;
        return true;
      })
      .map((o) => {
        let interestsList = [];
        try {
          interestsList = typeof o.interests === 'string' ? JSON.parse(o.interests) : (o.interests || []);
        } catch {}
        if (!Array.isArray(interestsList)) interestsList = [];

        const realPhotos = extractRealPhotos(o.photos, o.image);
        const hasRealPhoto = realPhotos.length > 0;
        const compat = calculateFullCompatibility(myProfile || { element: 'Éter' }, {
          element: o.element,
          life_path_number: o.life_path_number,
          archetype: o.archetype,
          interests: interestsList,
          intent: o.intent
        });
        const activity = formatActivityStatus(o.last_seen_at);
        const weight = compat.score + (hasRealPhoto ? 12 : 0) + (activity ? 6 : 0);
        return { raw: o, realPhotos, hasRealPhoto, interestsList, compat, activity, weight };
      })
      .sort((a, b) => b.weight - a.weight);

    if (scored.length === 0) {
      return NextResponse.json({ pick: null, dateKey, empty: true });
    }

    const pool = scored.slice(0, Math.min(3, scored.length));
    const seed = deterministicHash(`${activeMyId}:${dateKey}`);
    const chosen = pool[seed % pool.length];
    const o = chosen.raw;

    let age = null;
    if (o.birth_date && o.birth_date.length >= 4) {
      const birthYear = parseInt(o.birth_date.slice(0, 4), 10);
      if (!Number.isNaN(birthYear) && birthYear > 1920 && birthYear < 2015) {
        age = Math.max(18, new Date().getFullYear() - birthYear);
      }
    }

    const avatar = chosen.hasRealPhoto
      ? chosen.realPhotos[0]
      : getAstralAvatarDataUri({ name: o.name, sign: o.sign, element: o.element, variant: 'avatar' });

    const quote = DAILY_QUOTES[seed % DAILY_QUOTES.length];

    return NextResponse.json({
      dateKey,
      empty: false,
      mySign: myProfile?.sign || 'Tu Signo',
      myElement: myProfile?.element || 'Éter',
      pick: {
        id: o.user_id,
        name: o.name,
        age,
        image: avatar,
        photos: chosen.hasRealPhoto ? chosen.realPhotos : [avatar],
        hasRealPhoto: chosen.hasRealPhoto,
        sign: o.sign,
        element: o.element,
        path: o.life_path_number,
        archetype: o.archetype,
        bio: o.bio,
        intent: o.intent,
        location: o.location,
        interests: chosen.interestsList,
        prompts: parseAstralPrompts(o.prompts),
        activity: chosen.activity,
        is_verified: Boolean(o.is_verified),
        affinity: chosen.compat.percent,
        affinityScore: chosen.compat.score,
        compatibilityReason: chosen.compat.reason,
        compatibilityHighlights: chosen.compat.highlights,
        sharedInterests: chosen.compat.sharedInterests,
        cosmicQuote: quote
      }
    });
  } catch (err) {
    console.error('[GET /api/daily-pick] Error:', err);
    return NextResponse.json({ pick: null, dateKey, empty: true });
  }
}
