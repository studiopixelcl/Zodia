import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId, signSessionToken, buildSessionCookieHeader } from '../../../lib/auth-edge';
import { getDB } from '../../../lib/cloudflare';
import { calculateAstralProfile } from '../../../lib/astrology';
import { isPlaceholderImageUrl, extractRealPhotos } from '../../../lib/astral-avatar';
import { parseAstralPrompts } from '../../../lib/dating';
import { sendWelcomeEmail } from '../../../lib/resend';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { TERMS_VERSION } from '../../../lib/site-config';
import { ensureOfficialWelcome } from '../../../lib/official-account';

export const runtime = 'edge';

const SESSION_COOKIE_NAME = 'next-auth.session-token';

async function attachRefreshedSessionCookie(response, sessionPayload) {
  try {
    const signed = await signSessionToken(sessionPayload);
    response.headers.append('Set-Cookie', buildSessionCookieHeader(SESSION_COOKIE_NAME, signed));
  } catch { }
  return response;
}

// ─── GET /api/profile ─────────────────────────────────────────────────────────
export async function GET(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const db = await getDB();
  const rawId = resolveUserId(token);
  const userEmail = token.email ? token.email.toLowerCase().trim() : '';

  if (!db) {
    try {
      const { devStore } = await import('../../../lib/dev-store');
      const devUser = (devStore.users || []).find(u => u.id === rawId || (userEmail && u.email?.toLowerCase() === userEmail));
      const dob = devUser?.fecha_nacimiento || token.dob || '1998-07-15';
      const astralProfile = calculateAstralProfile(dob);

      return NextResponse.json({
        exists: true,
        profile: {
          user_id: devUser?.id || rawId,
          birth_date: dob,
          sign: astralProfile.sign,
          element: astralProfile.element,
          life_path_number: astralProfile.lifePath,
          archetype: astralProfile.archetype,
          luz: astralProfile.luz,
          sombra: astralProfile.sombra,
          bio: devUser?.bio || 'Amante de la astrología, la música y las conversaciones profundas bajo las estrellas ✨',
          intent: devUser?.intent || 'Citas y Pareja',
          location: devUser?.location || 'Santiago, Chile',
          city: devUser?.city || 'Santiago',
          gender: devUser?.gender || '',
          seeking: devUser?.seeking || 'todos',
          prompts: devUser?.prompts || '[]',
          blind_date_opt_in: devUser?.blind_date_opt_in || 0,
          photos: devUser?.photos || '[]',
          video_url: devUser?.video_url || null,
          interests: devUser?.interests || JSON.stringify(['Música indie', 'Café de especialidad', 'Astrología']),
          user_name: devUser?.name || token.name || 'Sintonizador',
          user_image: devUser?.image || token.picture || null
        }
      });
    } catch {
      const dob = token.dob || '1998-07-15';
      const astralProfile = calculateAstralProfile(dob);
      return NextResponse.json({
        exists: true,
        profile: {
          user_id: rawId,
          birth_date: dob,
          sign: astralProfile.sign,
          element: astralProfile.element,
          life_path_number: astralProfile.lifePath,
          archetype: astralProfile.archetype,
          user_name: token.name || 'Sintonizador',
          user_image: token.picture || null
        }
      });
    }
  }

  try {
    await ensureDatabaseSchema(db);
    const canonicalId = await resolveCanonicalUserId(db, token);
    const searchId = canonicalId || rawId;

    let profile = await db.prepare(`
      SELECT
        p.*,
        COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.nombre_completo, ''), NULLIF(u.name, ''), u.email, 'Sintonizador') AS user_name,
        COALESCE(u.avatar_url, u.image) AS user_image,
        COALESCE(u.plan_tier, 'free') AS plan_tier
      FROM astral_profiles p
      LEFT JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ? 
         OR (u.email IS NOT NULL AND LOWER(u.email) = LOWER(?))
         OR p.user_id IN (SELECT id FROM users WHERE LOWER(email) = LOWER(?))
    `).bind(searchId, userEmail, userEmail).first();

    // Si el usuario o el perfil astral no existían en D1, generarlos y registrarlos inmediatamente
    if (!profile) {
      let u = await db.prepare(
        "SELECT id, name, nombre_actual, nombre_completo, email, image, avatar_url, fecha_nacimiento FROM users WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))"
      ).bind(searchId, userEmail).first();

      // Si no existía en users pero tiene sesión activa válida, auto-registrarlo en users
      if (!u && token && (token.email || token.name)) {
        const fallbackName = token.name || 'Sintonizador';
        const fallbackEmail = userEmail || `${searchId}@zodia.eter`;
        const fallbackImage = token.picture || token.image || `https://ui-avatars.com/api/?name=${encodeURIComponent(fallbackName)}&background=0284c7&color=fff&bold=true`;
        const fallbackDob = token.dob || '1998-07-15';

        const fallbackHash = 'oauth_' + searchId;
        try {
          await db.prepare(`
            INSERT INTO users (id, email, name, nombre_actual, nombre_completo, fecha_nacimiento, image, avatar_url, status, password_hash)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
            ON CONFLICT(id) DO UPDATE SET
              name = COALESCE(users.name, excluded.name),
              nombre_actual = COALESCE(users.nombre_actual, excluded.nombre_actual),
              image = COALESCE(users.image, excluded.image),
              avatar_url = COALESCE(users.avatar_url, excluded.avatar_url),
              status = 'active'
          `).bind(searchId, fallbackEmail, fallbackName, fallbackName, fallbackName, fallbackDob, fallbackImage, fallbackImage, fallbackHash).run();
        } catch (uInsErr) {
          try {
            await db.prepare(`
              INSERT INTO users (id, email, name, image, password_hash) VALUES (?, ?, ?, ?, ?)
            `).bind(searchId, fallbackEmail, fallbackName, fallbackImage, fallbackHash).run();
          } catch { }
        }

        u = await db.prepare("SELECT * FROM users WHERE id = ?").bind(searchId).first();
      }

      if (u) {
        const effectiveDob = u.fecha_nacimiento || token.dob || '1998-07-15';
        const astral = calculateAstralProfile(effectiveDob);
        const effectiveId = u.id || searchId;

        try {
          await db.prepare(`
            INSERT INTO astral_profiles (
              user_id, birth_date, sign, element, life_path_number, archetype, luz, sombra, intent, location
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Citas y Pareja', 'Santiago, Chile')
            ON CONFLICT(user_id) DO UPDATE SET
              birth_date = COALESCE(astral_profiles.birth_date, excluded.birth_date),
              sign = COALESCE(astral_profiles.sign, excluded.sign),
              element = COALESCE(astral_profiles.element, excluded.element)
          `).bind(
            effectiveId,
            effectiveDob,
            astral.sign,
            astral.element,
            astral.lifePath,
            astral.archetype,
            astral.luz,
            astral.sombra
          ).run();

          profile = await db.prepare("SELECT * FROM astral_profiles WHERE user_id = ?").bind(effectiveId).first();
          if (profile) {
            profile.user_name = u.nombre_actual || u.nombre_completo || u.name || token.name || 'Sintonizador';
            profile.user_image = u.avatar_url || u.image || token.picture || null;
          }
        } catch (genErr) {
          console.warn('[GET /api/profile] Auto-generate astral_profile warning:', genErr.message);
        }
      }
    }

    if (profile) {
      // Actualizar marca de actividad reciente sin bloquear la respuesta
      db.prepare(`UPDATE users SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(profile.user_id).run().catch(() => { });
      const realPhotos = extractRealPhotos(profile.photos, profile.user_image);
      if (realPhotos.length > 0 && isPlaceholderImageUrl(profile.user_image)) {
        profile.user_image = realPhotos[0];
      } else if (isPlaceholderImageUrl(profile.user_image)) {
        profile.user_image = null;
      }
    }

    return NextResponse.json({ exists: !!profile, profile: profile ?? null });

  } catch (err) {
    console.error('[GET /api/profile] Error D1:', err);
    return NextResponse.json(
      { error: 'Fallo al consultar el perfil astral.' },
      { status: 500 }
    );
  }
}

// ─── POST /api/profile ────────────────────────────────────────────────────────
export async function POST(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const db = await getDB();
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
  }

  const { dob, name, image, bio, intent, location, city, gender, seeking, prompts, blind_date_opt_in, acceptedTerms, termsVersion, photos, video_url, interests, is_verified, is_ghost_mode } = body;
  const acceptedTermsVer = acceptedTerms ? String(termsVersion || TERMS_VERSION).slice(0, 32) : '';
  const cleanBlindOptIn = blind_date_opt_in !== undefined ? (blind_date_opt_in ? 1 : 0) : undefined;
  const cleanPromptsStr = prompts !== undefined ? JSON.stringify(parseAstralPrompts(prompts)) : undefined;
  const ALLOWED_GENDERS = new Set(['', 'mujer', 'hombre', 'no_binario', 'fluido', 'otro', 'prefiero_no']);
  const ALLOWED_SEEKING = new Set(['todos', 'mujeres', 'hombres']);
  const cleanGender = gender !== undefined ? (ALLOWED_GENDERS.has(String(gender).toLowerCase()) ? String(gender).toLowerCase() : '') : undefined;
  const cleanSeeking = seeking !== undefined ? (ALLOWED_SEEKING.has(String(seeking).toLowerCase()) ? String(seeking).toLowerCase() : 'todos') : undefined;
  const cleanCity = city !== undefined
    ? String(city || '').trim().slice(0, 60)
    : (location !== undefined ? String(location || '').split(',')[0].trim().slice(0, 60) : undefined);
  const rawId = resolveUserId(token);
  const userName = name ?? token.name ?? 'Sintonizador';
  const userEmail = token.email ? token.email.toLowerCase().trim() : `${rawId}@zodia.eter`;
  const cleanImage = (image && typeof image === 'string' && !isPlaceholderImageUrl(image)) ? image : null;

  let actualUserId = rawId;
  let existingDbImage = null;
  let existingDbDob = null;
  let wasWithoutDob = false;

  if (db) {
    try {
      await ensureDatabaseSchema(db);

      const existingUser = await db.prepare(
        "SELECT id, name, nombre_actual, fecha_nacimiento, COALESCE(avatar_url, image) AS current_image FROM users WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))"
      ).bind(rawId, userEmail).first();

      if (existingUser) {
        actualUserId = existingUser.id;
        existingDbDob = existingUser.fecha_nacimiento || null;
        if (existingUser.current_image && !isPlaceholderImageUrl(existingUser.current_image)) {
          existingDbImage = existingUser.current_image;
        }
        if (!existingUser.fecha_nacimiento) {
          wasWithoutDob = true;
        }
      } else {
        wasWithoutDob = true;
        const fallbackHash = 'oauth_' + actualUserId;
        const effectiveDob = dob || '1998-07-15';
        try {
          await db.prepare(`
            INSERT INTO users (id, email, name, nombre_actual, nombre_completo, fecha_nacimiento, image, avatar_url, status, password_hash)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
            ON CONFLICT(id) DO UPDATE SET
              name = COALESCE(users.name, excluded.name),
              nombre_actual = COALESCE(users.nombre_actual, excluded.nombre_actual),
              nombre_completo = COALESCE(users.nombre_completo, excluded.nombre_completo),
              image = COALESCE(excluded.image, users.image),
              avatar_url = COALESCE(excluded.avatar_url, users.avatar_url),
              status = 'active'
          `).bind(actualUserId, userEmail, userName, userName, userName, effectiveDob, cleanImage, cleanImage, fallbackHash).run();
        } catch (insErr) {
          const reCheck = await db.prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)").bind(userEmail).first();
          if (reCheck?.id) {
            actualUserId = reCheck.id;
          } else {
            try {
              await db.prepare("INSERT INTO users (id, email, name, image, password_hash, fecha_nacimiento) VALUES (?, ?, ?, ?, ?, ?)").bind(actualUserId, userEmail, userName, cleanImage, fallbackHash, effectiveDob).run();
            } catch { }
          }
        }
      }
    } catch (e) {
      console.warn('[POST /api/profile] Check user error:', e.message);
    }
  }

  // 1. Si es solo una actualización de avatar
  if (cleanImage && !dob && name === undefined && bio === undefined && intent === undefined && photos === undefined && video_url === undefined && interests === undefined) {
    if (db) {
      try {
        await db.prepare(`
          UPDATE users 
          SET image = ?, avatar_url = ? 
          WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))
        `).bind(cleanImage, cleanImage, actualUserId, userEmail).run();

        // Si el perfil astral aún no tenía fotos en su galería, agregar esta foto como principal
        const existingAstralPhotos = await db.prepare(
          "SELECT photos FROM astral_profiles WHERE user_id = ?"
        ).bind(actualUserId).first().catch(() => null);
        if (existingAstralPhotos) {
          const currentReal = extractRealPhotos(existingAstralPhotos.photos);
          if (currentReal.length === 0) {
            await db.prepare("UPDATE astral_profiles SET photos = ? WHERE user_id = ?")
              .bind(JSON.stringify([cleanImage]), actualUserId).run().catch(() => { });
          }
        }

        const res = NextResponse.json({ success: true, image: cleanImage });
        return await attachRefreshedSessionCookie(res, {
          id: actualUserId,
          name: userName,
          email: userEmail,
          image: cleanImage,
          dob: existingDbDob || token.dob || ''
        });
      } catch (err) {
        console.error('[POST /api/profile] Error al actualizar imagen:', err);
        return NextResponse.json({ error: 'Error al guardar la imagen.' }, { status: 500 });
      }
    }
    return NextResponse.json({ success: true, mock: true, image: cleanImage });
  }

  // 2. Si se incluye dob (fecha de nacimiento): recalculamos toda la carta astral y actualizamos users + astral_profiles
  if (dob) {
    let astralProfile;
    try {
      astralProfile = calculateAstralProfile(dob);
    } catch (err) {
      console.error('[POST /api/profile] Fecha inválida:', dob, err);
      return NextResponse.json({ error: 'Fecha de nacimiento inválida.' }, { status: 400 });
    }

    const finalProfileImage = cleanImage || existingDbImage || null;
    let resolvedPhotosParam = null;
    if (photos !== undefined) {
      resolvedPhotosParam = typeof photos === 'string' ? photos : JSON.stringify(photos || []);
    } else if (cleanImage) {
      resolvedPhotosParam = JSON.stringify([cleanImage]);
    }
    const interestsStr = interests !== undefined
      ? (typeof interests === 'string' ? interests : JSON.stringify(interests || []))
      : null;

    if (db) {
      try {
        await db.prepare(`
          UPDATE users 
          SET fecha_nacimiento = ?,
              name = COALESCE(?, name),
              nombre_actual = COALESCE(?, nombre_actual),
              nombre_completo = COALESCE(?, nombre_completo),
              image = COALESCE(?, image),
              avatar_url = COALESCE(?, avatar_url),
              accepted_terms_at = CASE WHEN ? != '' THEN CURRENT_TIMESTAMP ELSE accepted_terms_at END,
              accepted_terms_version = CASE WHEN ? != '' THEN ? ELSE accepted_terms_version END
          WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))
        `).bind(dob, name ?? null, name ?? null, name ?? null, cleanImage, cleanImage, acceptedTermsVer, acceptedTermsVer, acceptedTermsVer, actualUserId, userEmail).run();
      } catch (uErr) {
        console.warn('[POST /api/profile] Error actualizando users con dob:', uErr.message);
      }

      try {
        await db.prepare(`
          INSERT INTO astral_profiles (
            user_id, birth_date, sign, element, life_path_number, archetype, luz, sombra, bio, intent, location, city, gender, seeking, prompts, photos, video_url, interests
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET
            birth_date = excluded.birth_date,
            sign = excluded.sign,
            element = excluded.element,
            life_path_number = excluded.life_path_number,
            archetype = excluded.archetype,
            luz = excluded.luz,
            sombra = excluded.sombra,
            bio = COALESCE(excluded.bio, astral_profiles.bio),
            intent = COALESCE(excluded.intent, astral_profiles.intent),
            location = COALESCE(excluded.location, astral_profiles.location),
            city = COALESCE(excluded.city, astral_profiles.city),
            gender = COALESCE(excluded.gender, astral_profiles.gender),
            seeking = COALESCE(excluded.seeking, astral_profiles.seeking),
            prompts = COALESCE(excluded.prompts, astral_profiles.prompts),
            photos = COALESCE(excluded.photos, astral_profiles.photos),
            video_url = COALESCE(excluded.video_url, astral_profiles.video_url),
            interests = COALESCE(excluded.interests, astral_profiles.interests)
        `).bind(
          actualUserId,
          dob,
          astralProfile.sign,
          astralProfile.element,
          astralProfile.lifePath,
          astralProfile.archetype,
          astralProfile.luz,
          astralProfile.sombra,
          bio ?? null,
          intent ?? null,
          location ?? null,
          cleanCity ?? null,
          cleanGender ?? null,
          cleanSeeking ?? null,
          cleanPromptsStr ?? null,
          resolvedPhotosParam,
          video_url !== undefined ? video_url : null,
          interestsStr
        ).run();
      } catch (pErr) {
        console.error('[POST /api/profile] Error al persistir astral_profiles con dob:', pErr);
      }
    }

    // Si es su primer registro de fecha de nacimiento y tiene correo real, enviar correo de bienvenida
    if (wasWithoutDob && userEmail.includes('@') && !userEmail.endsWith('@zodia.eter')) {
      try {
        await sendWelcomeEmail({
          to: userEmail,
          name: name || userName,
          sign: astralProfile.sign,
          element: astralProfile.element,
          lifePath: astralProfile.lifePath
        });
      } catch (mailErr) {
        console.warn('[Resend Welcome Email Error]:', mailErr.message);
      }
    }

    // Enviar mensaje oficial de bienvenida una sola vez al completar onboarding legal
    if (db && (wasWithoutDob || acceptedTermsVer)) {
      await ensureOfficialWelcome(db, actualUserId, name || userName, astralProfile.sign, astralProfile.element);
    }

    const res = NextResponse.json({
      success: true,
      profile: {
        user_id: actualUserId,
        birth_date: dob,
        sign: astralProfile.sign,
        element: astralProfile.element,
        life_path_number: astralProfile.lifePath,
        archetype: astralProfile.archetype,
        luz: astralProfile.luz,
        sombra: astralProfile.sombra,
        bio: bio ?? '',
        intent: intent ?? 'Citas y Pareja',
        location: location ?? '',
        city: cleanCity ?? '',
        gender: cleanGender ?? '',
        seeking: cleanSeeking ?? 'todos',
        prompts: cleanPromptsStr ?? '[]',
        photos: resolvedPhotosParam || (finalProfileImage ? JSON.stringify([finalProfileImage]) : '[]'),
        video_url: video_url ?? null,
        interests: interestsStr || '[]',
        user_name: name || userName,
        user_image: finalProfileImage
      }
    });

    return await attachRefreshedSessionCookie(res, {
      id: actualUserId,
      name: name || userName,
      email: userEmail,
      image: finalProfileImage,
      dob
    });
  }

  // 3. Si es una actualización de detalles sin cambiar dob
  if (name !== undefined || bio !== undefined || intent !== undefined || location !== undefined || city !== undefined || gender !== undefined || seeking !== undefined || prompts !== undefined || blind_date_opt_in !== undefined || photos !== undefined || video_url !== undefined || interests !== undefined || image !== undefined || is_verified !== undefined || is_ghost_mode !== undefined) {
    if (db) {
      try {
        const firstPhoto = Array.isArray(photos) && photos.length > 0 ? photos[0] : (typeof photos === 'string' && photos.startsWith('[') ? JSON.parse(photos)[0] : null);
        const cleanFirstPhoto = (firstPhoto && !isPlaceholderImageUrl(firstPhoto)) ? firstPhoto : null;
        const resolvedImage = cleanImage || cleanFirstPhoto || null;
        const verifiedVal = is_verified !== undefined ? (is_verified ? 1 : 0) : null;
        const ghostVal = is_ghost_mode !== undefined ? (is_ghost_mode ? 1 : 0) : null;

        await db.prepare(`
          UPDATE users 
          SET name = COALESCE(?, name),
              nombre_actual = COALESCE(?, nombre_actual),
              nombre_completo = COALESCE(?, nombre_completo),
              image = COALESCE(?, image),
              avatar_url = COALESCE(?, avatar_url),
              is_verified = COALESCE(?, is_verified),
              is_ghost_mode = COALESCE(?, is_ghost_mode)
          WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))
        `).bind(name ?? null, name ?? null, name ?? null, resolvedImage, resolvedImage, verifiedVal, ghostVal, actualUserId, userEmail).run();

        const photosStr = typeof photos === 'string' ? photos : JSON.stringify(photos || []);
        const interestsStr = typeof interests === 'string' ? interests : JSON.stringify(interests || []);

        // Comprobar si ya existe el registro en astral_profiles
        const existingAstral = await db.prepare(
          "SELECT user_id, birth_date, is_verified, is_ghost_mode FROM astral_profiles WHERE user_id = ? OR user_id = ?"
        ).bind(actualUserId, userEmail).first();

        if (existingAstral) {
          await db.prepare(`
            UPDATE astral_profiles
            SET bio = COALESCE(?, bio),
                intent = COALESCE(?, intent),
                location = COALESCE(?, location),
                city = COALESCE(?, city),
                gender = COALESCE(?, gender),
                seeking = COALESCE(?, seeking),
                prompts = COALESCE(?, prompts),
                blind_date_opt_in = COALESCE(?, blind_date_opt_in),
                photos = COALESCE(?, photos),
                video_url = COALESCE(?, video_url),
                interests = COALESCE(?, interests),
                is_verified = COALESCE(?, is_verified),
                is_ghost_mode = COALESCE(?, is_ghost_mode)
            WHERE user_id = ?
          `).bind(
            bio ?? null,
            intent ?? null,
            location ?? null,
            cleanCity ?? null,
            cleanGender ?? null,
            cleanSeeking ?? null,
            cleanPromptsStr ?? null,
            cleanBlindOptIn ?? null,
            photos !== undefined ? photosStr : null,
            video_url !== undefined ? video_url : null,
            interests !== undefined ? interestsStr : null,
            verifiedVal,
            ghostVal,
            existingAstral.user_id
          ).run();
        } else {
          // Si no existía fila en astral_profiles, crearla con valores astrales calculados
          const uRow = await db.prepare("SELECT fecha_nacimiento FROM users WHERE id = ?").bind(actualUserId).first();
          const birthDate = uRow?.fecha_nacimiento || '1998-07-15';
          const astral = calculateAstralProfile(birthDate);

          await db.prepare(`
            INSERT INTO astral_profiles (
              user_id, birth_date, sign, element, life_path_number, archetype, luz, sombra, bio, intent, location, photos, video_url, interests, is_verified, is_ghost_mode
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).bind(
            actualUserId,
            birthDate,
            astral.sign,
            astral.element,
            astral.lifePath,
            astral.archetype,
            astral.luz,
            astral.sombra,
            bio ?? null,
            intent ?? 'Citas y Pareja',
            location ?? 'Santiago, Chile',
            photosStr,
            video_url ?? null,
            interestsStr,
            verifiedVal ?? 0,
            ghostVal ?? 0
          ).run();
        }
      } catch (err) {
        console.error('[POST /api/profile] Error al actualizar detalles:', err);
        return NextResponse.json({ error: 'Error al actualizar detalles del perfil.' }, { status: 500 });
      }
    }

    return NextResponse.json({
      success: true,
      profile: {
        user_id: actualUserId,
        user_name: name || userName,
        bio: bio ?? '',
        intent: intent ?? 'Citas y Pareja',
        location: location ?? '',
        city: cleanCity ?? '',
        gender: cleanGender ?? '',
        seeking: cleanSeeking ?? 'todos',
        prompts: cleanPromptsStr ?? '[]',
        blind_date_opt_in: cleanBlindOptIn ?? 0,
        photos: photos !== undefined ? (typeof photos === 'string' ? photos : JSON.stringify(photos)) : '[]',
        video_url: video_url ?? null,
        interests: interests !== undefined ? (typeof interests === 'string' ? interests : JSON.stringify(interests)) : '[]',
        is_verified: is_verified !== undefined ? (is_verified ? 1 : 0) : 0,
        is_ghost_mode: is_ghost_mode !== undefined ? (is_ghost_mode ? 1 : 0) : 0
      }
    });
  }

  return NextResponse.json({ error: 'La fecha de nacimiento es requerida.' }, { status: 400 });
}
