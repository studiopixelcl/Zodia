import { checkAdminSession } from '../../../../lib/admin-auth';
import { getDB } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { resolveAstralImage } from '../../../../lib/astral-avatar';

export const runtime = 'edge';

function isSystemUserId(id, email = '') {
  if (!id) return true;
  return (
    id.startsWith('candidate_') ||
    id.startsWith('guide_') ||
    id === 'zodia_bot' ||
    id === 'admin_zodia' ||
    id === 'tuner_bot_spam' ||
    (email && email.endsWith('@zodia.eter'))
  );
}

export async function GET(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  const db = await getDB();
  if (!db) {
    try {
      const { devStore } = await import('../../../../lib/dev-store');
      const usersCollection = devStore.users instanceof Map
        ? Array.from(devStore.users.values())
        : (Array.isArray(devStore.users) ? devStore.users : []);

      const realUsers = usersCollection.filter(u => !isSystemUserId(u.id, u.email));

      return new Response(JSON.stringify({
        totalUsers: realUsers.length,
        activeUsers: realUsers.filter(u => (u.status || 'active') !== 'banned').length,
        bannedUsers: realUsers.filter(u => u.status === 'banned').length,
        totalMatches: (devStore.resonances || []).length,
        totalMessages: (devStore.messages || []).length,
        totalPosts: 0,
        activeStories: 0,
        recentUsers: realUsers.slice(0, 6)
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    } catch {
      return new Response(JSON.stringify({
        totalUsers: 0,
        activeUsers: 0,
        bannedUsers: 0,
        totalMatches: 0,
        totalMessages: 0,
        totalPosts: 0,
        activeStories: 0,
        recentUsers: []
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }

  try {
    await ensureDatabaseSchema(db);

    const [
      usersCountRes,
      bannedCountRes,
      matchesCountRes,
      messagesCountRes,
      postsCountRes,
      storiesCountRes,
      recentUsersRes
    ] = await Promise.all([
      db.prepare(`
        SELECT COUNT(*) as count FROM users
        WHERE id NOT LIKE 'candidate_%'
          AND id NOT LIKE 'guide_%'
          AND id != 'zodia_bot'
          AND id != 'admin_zodia'
          AND id != 'tuner_bot_spam'
          AND (email IS NULL OR email NOT LIKE '%@zodia.eter')
      `).first(),
      db.prepare(`
        SELECT COUNT(*) as count FROM users
        WHERE id NOT LIKE 'candidate_%'
          AND id NOT LIKE 'guide_%'
          AND id != 'zodia_bot'
          AND id != 'admin_zodia'
          AND id != 'tuner_bot_spam'
          AND (email IS NULL OR email NOT LIKE '%@zodia.eter')
          AND status = 'banned'
      `).first(),
      db.prepare(`
        SELECT COUNT(*) as count FROM resonances 
        WHERE user_a_id NOT LIKE 'candidate_%' AND user_b_id NOT LIKE 'candidate_%'
      `).first(),
      db.prepare(`
        SELECT COUNT(*) as count FROM messages 
        WHERE sender_id NOT LIKE 'candidate_%' AND receiver_id NOT LIKE 'candidate_%'
          AND sender_id != 'zodia_bot' AND receiver_id != 'zodia_bot'
      `).first(),
      db.prepare(`SELECT COUNT(*) as count FROM feed_posts`).first().catch(() => ({ count: 0 })),
      db.prepare(`SELECT COUNT(*) as count FROM astral_stories WHERE expires_at > CURRENT_TIMESTAMP`).first().catch(() => ({ count: 0 })),
      db.prepare(`
        SELECT 
          u.id, 
          COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.nombre_completo, ''), NULLIF(u.name, ''), u.email, 'Sintonizador') as name, 
          u.email, 
          COALESCE(u.avatar_url, u.image) as image, 
          COALESCE(u.status, 'active') as status, 
          COALESCE(u.is_verified, p.is_verified, 0) as is_verified,
          u.created_at,
          COALESCE(NULLIF(u.fecha_nacimiento, ''), p.birth_date, 'Sin registrar') as birth_date,
          COALESCE(p.sign, 'Sin calcular') as sign, 
          COALESCE(p.element, 'Éter') as element,
          p.photos
        FROM users u
        LEFT JOIN astral_profiles p ON (
          p.user_id = u.id 
          OR (u.email IS NOT NULL AND LOWER(p.user_id) = LOWER(u.email))
          OR (u.email IS NOT NULL AND p.user_id IN (SELECT id FROM users WHERE LOWER(email) = LOWER(u.email)))
        )
        WHERE u.id NOT LIKE 'candidate_%'
          AND u.id NOT LIKE 'guide_%'
          AND u.id != 'zodia_bot'
          AND u.id != 'admin_zodia'
          AND u.id != 'tuner_bot_spam'
          AND (u.email IS NULL OR u.email NOT LIKE '%@zodia.eter')
        ORDER BY COALESCE(u.created_at, u.rowid) DESC
        LIMIT 8
      `).all()
    ]);

    const recentUsers = (recentUsersRes?.results || []).map(u => ({
      ...u,
      image: resolveAstralImage(u, 'avatar'),
      is_verified: u.is_verified === 1 || u.is_verified === true
    }));

    return new Response(JSON.stringify({
      totalUsers: usersCountRes?.count || 0,
      activeUsers: Math.max(0, (usersCountRes?.count || 0) - (bannedCountRes?.count || 0)),
      bannedUsers: bannedCountRes?.count || 0,
      totalMatches: matchesCountRes?.count || 0,
      totalMessages: messagesCountRes?.count || 0,
      totalPosts: postsCountRes?.count || 0,
      activeStories: storiesCountRes?.count || 0,
      recentUsers
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
