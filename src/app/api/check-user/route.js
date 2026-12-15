export const runtime = 'edge';

import { getDB } from '../../../lib/cloudflare';
import { getAuthUser, resolveUserId } from '../../../lib/auth-edge';
import { isPlaceholderImageUrl } from '../../../lib/astral-avatar';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { calculateAstralProfile } from '../../../lib/astrology';

/**
 * Endpoint: GET /api/check-user?name=<term> o ?action=sync
 * Comprueba si un sintonizador ya está registrado o sincroniza datos básicos sin sobrescribir fotos reales.
 */
export async function GET(request) {
  try {
    const db = await getDB();
    const { searchParams } = new URL(request.url);
    const nameQuery = searchParams.get('name')?.trim();
    const action = searchParams.get('action');

    if (action === 'sync') {
      const token = await getAuthUser(request);
      if (!token) {
        return new Response(JSON.stringify({ success: false, error: 'No autorizado' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const tokenUserId = resolveUserId(token);
      const syncEmail = (token.email || searchParams.get('email') || '').toLowerCase().trim();
      const syncName = searchParams.get('name')?.trim() || token.name || 'Sintonizador';
      const rawSyncImage = searchParams.get('image')?.trim() || '';
      const cleanSyncImage = !isPlaceholderImageUrl(rawSyncImage) ? rawSyncImage : null;
      const syncDob = searchParams.get('dob')?.trim() || token.dob || '1998-07-15';
      const syncId = tokenUserId || searchParams.get('id')?.trim() || ('tuner_' + (syncEmail ? syncEmail.replace(/[@.]/g, '_') : Date.now()));

      if (db && syncEmail) {
        try {
          await ensureDatabaseSchema(db);

          // Verificar si ya tiene foto real guardada para jamás sobrescribirla con placeholders o vacío
          const existing = await db.prepare(
            "SELECT id, image, avatar_url FROM users WHERE id = ? OR LOWER(email) = LOWER(?)"
          ).bind(syncId, syncEmail).first();

          const currentRealImg = existing
            ? (!isPlaceholderImageUrl(existing.avatar_url) ? existing.avatar_url : (!isPlaceholderImageUrl(existing.image) ? existing.image : null))
            : null;
          const finalImg = cleanSyncImage || currentRealImg || null;
          const targetId = existing?.id || syncId;

          if (existing) {
            await db.prepare(`
              UPDATE users
              SET name = COALESCE(?, name),
                  nombre_actual = COALESCE(?, nombre_actual),
                  image = COALESCE(?, image),
                  avatar_url = COALESCE(?, avatar_url),
                  fecha_nacimiento = COALESCE(NULLIF(fecha_nacimiento, ''), ?)
              WHERE id = ?
            `).bind(syncName, syncName, finalImg, finalImg, syncDob, targetId).run();
          } else {
            const defaultHash = 'oauth_' + Date.now();
            await db.prepare(`
              INSERT INTO users (id, email, name, nombre_completo, nombre_actual, fecha_nacimiento, image, avatar_url, status, password_hash)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
            `).bind(targetId, syncEmail, syncName, syncName, syncName, syncDob, finalImg, finalImg, defaultHash).run();
          }

          const astral = calculateAstralProfile(syncDob);

          await db.prepare(`
            INSERT INTO astral_profiles (
              user_id, birth_date, sign, element, life_path_number, archetype, luz, sombra, intent
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Citas y Pareja')
            ON CONFLICT(user_id) DO UPDATE SET
              birth_date = excluded.birth_date,
              sign = excluded.sign,
              element = excluded.element
          `).bind(
            targetId, syncDob, astral.sign, astral.element, astral.lifePath, astral.archetype, astral.luz, astral.sombra
          ).run();

          return new Response(JSON.stringify({ success: true, userId: targetId }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        } catch (e) {
          return new Response(JSON.stringify({ success: false, error: e.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      }

      return new Response(JSON.stringify({ success: true, mock: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (!nameQuery) {
      return new Response(JSON.stringify({ exists: false, error: "Nombre o identificador requerido." }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (!db) {
      return new Response(JSON.stringify({ exists: true, mock: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const cleanId = nameQuery.replace(/[@.]/g, '_').toLowerCase().replace(/\s+/g, '');
    const userId = cleanId.startsWith('tuner_') ? cleanId : 'tuner_' + cleanId;
    const userEmail = nameQuery.includes('@') ? nameQuery.toLowerCase() : `${userId}@zodia.eter`;

    const user = await db.prepare(`
      SELECT u.id, u.name, p.sign, p.element
      FROM users u
      LEFT JOIN astral_profiles p ON p.user_id = u.id
      WHERE LOWER(u.name) = LOWER(?) OR u.id = ? OR LOWER(u.email) = LOWER(?) OR u.id = ?
    `).bind(nameQuery, userId, userEmail, nameQuery).first();

    if (user) {
      return new Response(JSON.stringify({
        exists: true,
        user: {
          name: user.name,
          sign: user.sign,
          element: user.element
        }
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({ exists: false }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    console.error('[GET /api/check-user] Error:', err);
    return new Response(JSON.stringify({ exists: false, error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
