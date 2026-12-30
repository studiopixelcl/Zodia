import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB } from '../../../lib/cloudflare';
import { calculateFullCompatibility } from '../../../lib/astrology';
import { extractRealPhotos, getAstralAvatarDataUri } from '../../../lib/astral-avatar';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { getBlockedUserIds } from '../../../lib/blocks';
import { formatActivityStatus, parseAstralPrompts } from '../../../lib/dating';

export const runtime = 'edge';

export async function GET(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('mode')?.toLowerCase() || 'deck'; // 'deck' | 'likes' | 'radar'
  const search = searchParams.get('search')?.toLowerCase()?.trim() || '';
  const elementFilter = searchParams.get('element')?.toLowerCase() || 'todos';
  const signFilter = searchParams.get('sign')?.toLowerCase() || 'todos';
  const intentFilter = searchParams.get('intent')?.toLowerCase() || 'todos';
  const minScore = parseInt(searchParams.get('minScore') || '0', 10);
  const maxDistParam = searchParams.get('maxDist')?.toLowerCase() || 'todos';
  const locationScope = searchParams.get('locationScope')?.toLowerCase() || 'todos'; // 'todos' | 'ciudad'
  const onlyPhotos = searchParams.get('onlyPhotos') === '1';
  const lifePathFilter = parseInt(searchParams.get('lifePath') || '0', 10) || 0;
  const interestFilter = searchParams.get('interest')?.trim().toLowerCase() || '';
  const minAge = parseInt(searchParams.get('minAge') || '18', 10);
  const maxAge = parseInt(searchParams.get('maxAge') || '99', 10);

  const db = await getDB();
  const rawMyId = resolveUserId(token);
  const myEmail = token.email ? token.email.toLowerCase().trim() : '';

  const defaultMyProfile = {
    sign: "Capricornio",
    element: "Tierra",
    life_path_number: 9,
    archetype: "El Ermitaño"
  };

  let myProfile = defaultMyProfile;
  let othersList = [];
  let matchedIds = new Set();
  const mySwipesMap = new Map();
  const incomingLikesMap = new Map();

  if (db) {
    try {
      await ensureDatabaseSchema(db);
      const myCanonicalId = await resolveCanonicalUserId(db, token);
      const activeMyId = myCanonicalId || rawMyId;
      db.prepare(`UPDATE users SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(activeMyId).run().catch(() => {});

      // 1. Obtener mi perfil astral
      const fetched = await db.prepare(`
        SELECT p.* FROM astral_profiles p
        WHERE p.user_id = ? 
           OR p.user_id = ?
           OR (p.user_id IN (SELECT id FROM users WHERE LOWER(email) = LOWER(?)))
      `).bind(activeMyId, rawMyId, myEmail).first();

      if (fetched) {
        myProfile = fetched;
      }

      // 1.5 Obtener IDs de usuarios con los que ya existe Match mutuo (resonances)
      const matchesRows = await db.prepare(`
        SELECT CASE WHEN user_a_id IN (?, ?) THEN user_b_id ELSE user_a_id END AS other_id
        FROM resonances
        WHERE user_a_id IN (?, ?) OR user_b_id IN (?, ?)
      `).bind(activeMyId, rawMyId, activeMyId, rawMyId, activeMyId, rawMyId).all().catch(() => ({ results: [] }));

      matchedIds = new Set((matchesRows?.results || []).map(r => r.other_id).filter(Boolean));
      const blockedIds = await getBlockedUserIds(db, activeMyId, rawMyId);

      // 1.6 Obtener mis interacciones previas (like, superlike, pass) y los likes/superlikes recibidos
      const mySwipesRows = await db.prepare(`
        SELECT target_id, type FROM interactions
        WHERE user_id IN (?, ?)
      `).bind(activeMyId, rawMyId).all().catch(() => ({ results: [] }));

      for (const row of (mySwipesRows?.results || [])) {
        if (row.target_id) {
          mySwipesMap.set(row.target_id, row.type);
        }
      }

      const incomingRows = await db.prepare(`
        SELECT user_id, type, note, prompt_ref FROM interactions
        WHERE target_id IN (?, ?) AND type IN ('like', 'superlike')
      `).bind(activeMyId, rawMyId).all().catch(() => ({ results: [] }));

      for (const row of (incomingRows?.results || [])) {
        if (row.user_id && !matchedIds.has(row.user_id) && !blockedIds.has(row.user_id)) {
          const prev = incomingLikesMap.get(row.user_id);
          if (!prev || row.type === 'superlike') {
            incomingLikesMap.set(row.user_id, {
              type: row.type,
              note: row.note || '',
              promptRef: row.prompt_ref || ''
            });
          }
        }
      }

      // 2. Obtener todos los demás sintonizadores reales desde la tabla users
      const dbOthers = await db.prepare(`
        SELECT 
          u.id as user_id, 
          COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.nombre_completo, ''), NULLIF(u.name, ''), u.email, 'Sintonizador') as name, 
          COALESCE(u.avatar_url, u.image) as image,
          COALESCE(NULLIF(u.fecha_nacimiento, ''), p.birth_date, '1998-07-15') as birth_date,
          COALESCE(p.sign, 'Cosmos') as sign,
          COALESCE(p.element, 'Éter') as element,
          COALESCE(p.life_path_number, 9) as life_path_number,
          COALESCE(p.archetype, 'El Explorador') as archetype,
          COALESCE(p.bio, '') as bio,
          COALESCE(p.intent, 'Citas y Pareja') as intent,
          COALESCE(p.location, '') as location,
          COALESCE(p.city, '') as city,
          COALESCE(p.gender, '') as gender,
          COALESCE(p.seeking, 'todos') as seeking,
          COALESCE(p.prompts, '[]') as prompts,
          u.last_seen_at as last_seen_at,
          COALESCE(p.photos, '[]') as photos,
          p.video_url,
          COALESCE(p.interests, '[]') as interests,
          COALESCE(u.is_verified, p.is_verified, 0) as is_verified
        FROM users u
        LEFT JOIN astral_profiles p ON (
          p.user_id = u.id 
          OR (u.email IS NOT NULL AND LOWER(p.user_id) = LOWER(u.email))
          OR (u.email IS NOT NULL AND p.user_id IN (SELECT id FROM users WHERE LOWER(email) = LOWER(u.email)))
        )
        WHERE u.id NOT IN (?, ?)
          AND (u.email IS NULL OR LOWER(u.email) != LOWER(?))
          AND u.id NOT LIKE 'candidate_%'
          AND u.id NOT LIKE 'guide_%'
          AND u.id != 'zodia_bot'
          AND u.id != 'zodia_oficial'
          AND u.id != 'admin_zodia'
          AND (u.email IS NULL OR u.email NOT LIKE '%@zodia.eter')
          AND u.id != 'tuner_bot_spam'
          AND COALESCE(u.status, 'active') = 'active'
          AND COALESCE(u.is_ghost_mode, p.is_ghost_mode, 0) = 0
        ORDER BY COALESCE(u.created_at, u.rowid) DESC
        LIMIT 60
      `).bind(activeMyId, rawMyId, myEmail).all();

      othersList = (dbOthers.results || [])
        .filter(o => {
          if (matchedIds.has(o.user_id) || blockedIds.has(o.user_id)) return false;
          if (mode === 'likes') return incomingLikesMap.has(o.user_id);
          if (mode === 'deck') return !mySwipesMap.has(o.user_id);
          return true; // 'radar': muestra la comunidad no-matcheada completa
        })
        .map(o => {
          const realPhotos = extractRealPhotos(o.photos, o.image);
          const hasRealPhoto = realPhotos.length > 0;

          let interestsList = [];
          try {
            interestsList = typeof o.interests === 'string' ? JSON.parse(o.interests) : (o.interests || []);
          } catch { }
          if (!Array.isArray(interestsList)) interestsList = [];

          let age = null;
          if (o.birth_date && o.birth_date.length >= 4) {
            const birthYear = parseInt(o.birth_date.slice(0, 4), 10);
            if (!isNaN(birthYear) && birthYear > 1920 && birthYear < 2015) {
              age = Math.max(18, new Date().getFullYear() - birthYear);
            }
          }

          const resolvedAvatar = hasRealPhoto
            ? realPhotos[0]
            : getAstralAvatarDataUri({ name: o.name, sign: o.sign, element: o.element, variant: 'avatar' });

          const cleanPhotos = hasRealPhoto
            ? realPhotos
            : [getAstralAvatarDataUri({ name: o.name, sign: o.sign, element: o.element, variant: 'card' })];

          return {
            id: o.user_id,
            name: o.name,
            age,
            image: resolvedAvatar,
            hasRealPhoto,
            sign: o.sign,
            element: o.element,
            path: o.life_path_number,
            archetype: o.archetype,
            bio: o.bio ?? '',
            intent: o.intent ?? 'Citas y Pareja',
            location: o.location ?? '',
            city: o.city ?? '',
            gender: o.gender ?? '',
            seeking: o.seeking ?? 'todos',
            prompts: parseAstralPrompts(o.prompts),
            activity: formatActivityStatus(o.last_seen_at),
            distanceKm: null,
            photos: cleanPhotos,
            video_url: o.video_url || null,
            interests: interestsList,
            is_verified: o.is_verified === 1 || o.is_verified === true,
            likedMe: incomingLikesMap.has(o.user_id),
            likedMeType: incomingLikesMap.get(o.user_id)?.type || null,
            likedMeNote: incomingLikesMap.get(o.user_id)?.note || '',
            likedMePromptRef: incomingLikesMap.get(o.user_id)?.promptRef || '',
            myInteraction: mySwipesMap.get(o.user_id) || null,
            isRealUser: true
          };
        });
    } catch (err) {
      console.error("Error consultando D1 en /api/resonances:", err);
    }
  }

  let myInterests = [];
  if (myProfile?.interests) {
    try {
      myInterests = typeof myProfile.interests === 'string' ? JSON.parse(myProfile.interests) : myProfile.interests;
    } catch {
      myInterests = [];
    }
  }

  // Filtro de compatibilidad por género / interés (respetuoso con perfiles aún sin configurar)
  const myGender = String(myProfile?.gender || '').toLowerCase();
  const mySeeking = String(myProfile?.seeking || 'todos').toLowerCase();
  const myCityNorm = String(myProfile?.city || (myProfile?.location || '').split(',')[0] || '').trim().toLowerCase();

  let resonances = othersList
    .filter(other => {
      const oGender = String(other.gender || '').toLowerCase();
      const oSeeking = String(other.seeking || 'todos').toLowerCase();
      if (mySeeking === 'mujeres' && oGender && oGender !== 'mujer') return false;
      if (mySeeking === 'hombres' && oGender && oGender !== 'hombre') return false;
      if (oSeeking === 'mujeres' && myGender && myGender !== 'mujer') return false;
      if (oSeeking === 'hombres' && myGender && myGender !== 'hombre') return false;
      return true;
    })
    .map(other => {
      const compat = calculateFullCompatibility(myProfile, {
        element: other.element,
        life_path_number: other.path ?? other.life_path_number,
        archetype: other.archetype,
        interests: other.interests,
        intent: other.intent
      });

      const otherCityNorm = String(other.city || (other.location || '').split(',')[0] || '').trim().toLowerCase();
      const sameCity = Boolean(myCityNorm && otherCityNorm && (myCityNorm === otherCityNorm || otherCityNorm.includes(myCityNorm) || myCityNorm.includes(otherCityNorm)));

      return {
        ...other,
        affinity: compat.percent,
        affinityScore: compat.score,
        baseAstralScore: compat.breakdown.element + compat.breakdown.lifePath + compat.breakdown.archetype,
        compatibilityReason: compat.reason,
        compatibilityHighlights: compat.highlights,
        sharedInterests: compat.sharedInterests,
        sameCity
      };
    });

  // Filtros dinámicos
  if (onlyPhotos) {
    resonances = resonances.filter(r => r.hasRealPhoto);
  }

  if (locationScope === 'ciudad' && myCityNorm) {
    resonances = resonances.filter(r => r.sameCity);
  }

  if (elementFilter && elementFilter !== 'todos') {
    resonances = resonances.filter(r => r.element?.toLowerCase() === elementFilter);
  }

  if (signFilter && signFilter !== 'todos') {
    resonances = resonances.filter(r => r.sign?.toLowerCase() === signFilter);
  }

  if (lifePathFilter > 0) {
    resonances = resonances.filter(r => Number(r.path) === lifePathFilter);
  }

  if (interestFilter) {
    resonances = resonances.filter(r =>
      Array.isArray(r.interests) && r.interests.some(i => String(i).toLowerCase().includes(interestFilter))
    );
  }

  if (intentFilter && intentFilter !== 'todos') {
    resonances = resonances.filter(r => r.intent?.toLowerCase()?.includes(intentFilter));
  }

  if (search) {
    resonances = resonances.filter(r =>
      r.name?.toLowerCase()?.includes(search) ||
      r.location?.toLowerCase()?.includes(search) ||
      r.bio?.toLowerCase()?.includes(search) ||
      r.sign?.toLowerCase()?.includes(search) ||
      r.interests?.some(i => i.toLowerCase().includes(search))
    );
  }

  if (minScore > 0) {
    resonances = resonances.filter(r => r.affinityScore >= minScore);
  }

  // Filtro por Distancia Geográfica máxima (km) cuando el perfil dispone de distancia real
  if (maxDistParam && maxDistParam !== 'todos') {
    const maxD = parseInt(maxDistParam, 10);
    if (!isNaN(maxD) && maxD > 0) {
      resonances = resonances.filter(r => r.distanceKm == null || r.distanceKm <= maxD);
    }
  }

  // Filtro por Rango de Edad
  if (minAge > 18 || maxAge < 99) {
    resonances = resonances.filter(r => {
      if (r.age == null) return true;
      return r.age >= minAge && r.age <= maxAge;
    });
  }

  // PRIORIDAD: 1) Superlike recibido, 2) Like recibido, 3) Foto real, 4) Misma ciudad, 5) Mayor afinidad
  const getLikePriority = (item) => {
    if (item.likedMeType === 'superlike') return 2;
    if (item.likedMeType === 'like') return 1;
    return 0;
  };

  resonances.sort((a, b) => {
    const likeDiff = getLikePriority(b) - getLikePriority(a);
    if (likeDiff !== 0) return likeDiff;
    if (a.isRealUser && !b.isRealUser) return -1;
    if (!a.isRealUser && b.isRealUser) return 1;
    if (a.hasRealPhoto && !b.hasRealPhoto) return -1;
    if (!a.hasRealPhoto && b.hasRealPhoto) return 1;
    if (a.sameCity && !b.sameCity) return -1;
    if (!a.sameCity && b.sameCity) return 1;
    return b.affinityScore - a.affinityScore;
  });

  return NextResponse.json(resonances);
}

export async function POST(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const db = await getDB();
  const rawId = resolveUserId(token);

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }

  const { targetUserId, score } = body;
  if (!targetUserId) {
    return NextResponse.json({ error: "ID de usuario objetivo requerido." }, { status: 400 });
  }

  if (!db) {
    return NextResponse.json({ success: true, mock: true });
  }

  try {
    await ensureDatabaseSchema(db);
    const myId = (await resolveCanonicalUserId(db, token)) || rawId;

    const existing = await db.prepare(`
      SELECT id FROM resonances
      WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)
    `).bind(myId, targetUserId, targetUserId, myId).first();

    if (!existing) {
      await db.prepare(`
        INSERT INTO resonances (user_a_id, user_b_id, score)
        VALUES (?, ?, ?)
      `).bind(myId, targetUserId, score ? parseInt(score) : 80).run();
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Error al registrar resonancia:", err);
    return NextResponse.json({ error: "Fallo al guardar la sintonización." }, { status: 500 });
  }
}