import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId } from '../../../../lib/auth-edge';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { OFFICIAL_ZODIA_ID } from '../../../../lib/official-account';

export const runtime = 'edge';

async function getDB() {
  try {
    const { getRequestContext } = await import('@cloudflare/next-on-pages');
    return getRequestContext()?.env?.DB ?? null;
  } catch {
    return null;
  }
}

function extractFirstPhoto(raw, fallbackUrl) {
  if (raw) {
    try {
      const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (Array.isArray(arr) && arr.length > 0 && typeof arr[0] === 'string' && arr[0]) {
        return arr[0];
      }
    } catch {
      // Fallback below
    }
  }
  return typeof fallbackUrl === 'string' && fallbackUrl ? fallbackUrl : null;
}

/**
 * GET /api/rpg/companions
 * Devuelve perfiles públicos reales de jugadores de Zodia para añadirlos como compañeros en Zelios.
 * Su nivel y estadísticas reflejan siempre el progreso real de su dueño en D1.
 */
export async function GET(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const userId = resolveUserId(token);
  const db = await getDB();

  if (!db) {
    return NextResponse.json({
      success: true,
      fromCloud: false,
      companions: [],
    });
  }

  try {
    await ensureDatabaseSchema(db);
    const { results } = await db
      .prepare(`
        SELECT
          r.user_id,
          r.level,
          r.sign,
          r.element,
          r.max_house_cleared,
          r.pvp_rank,
          r.updated_at,
          COALESCE(NULLIF(u.nombre_actual, ''), u.name, 'Viajero Astral') AS display_name,
          u.plan_tier,
          u.avatar_url,
          u.image,
          ap.photos
        FROM rpg_profiles r
        JOIN users u ON u.id = r.user_id
        LEFT JOIN astral_profiles ap ON ap.user_id = r.user_id
        WHERE r.user_id != ?
          AND r.user_id != ?
          AND COALESCE(u.status, 'active') = 'active'
        ORDER BY r.level DESC, r.max_house_cleared DESC, r.updated_at DESC
        LIMIT 24
      `)
      .bind(userId, OFFICIAL_ZODIA_ID)
      .all();

    const companions = (results || []).map((row) => ({
      userId: String(row.user_id),
      name: row.display_name || 'Viajero Astral',
      sign: row.sign || 'Aries',
      element: row.element || 'Fuego',
      level: Number(row.level || 1),
      maxHouseCleared: Number(row.max_house_cleared || 0),
      pvpRank: row.pvp_rank || 'Polvo Estelar I',
      planTier: row.plan_tier || 'free',
      photo: extractFirstPhoto(row.photos, row.avatar_url || row.image),
      updatedAt: row.updated_at || null,
    }));

    return NextResponse.json({
      success: true,
      fromCloud: true,
      companions,
    });
  } catch (err) {
    console.error('Error al consultar compañeros reales:', err);
    return NextResponse.json({ error: 'Error de base de datos' }, { status: 500 });
  }
}
