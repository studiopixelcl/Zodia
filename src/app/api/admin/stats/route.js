import { checkAdminSession } from '../../../../lib/admin-auth';
import { getDB } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { resolveAstralImage } from '../../../../lib/astral-avatar';

export const runtime = 'edge';

let statsCache = { ts: 0, payload: null };
const STATS_CACHE_TTL_MS = 15000;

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

  const { searchParams } = new URL(request.url);
  const forceRefresh = searchParams.get('refresh') === '1';
  if (!forceRefresh && statsCache.payload && Date.now() - statsCache.ts < STATS_CACHE_TTL_MS) {
    return new Response(statsCache.payload, {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'X-Zodia-Cache': 'HIT' }
    });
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

    // Métricas extendidas v2.0 (RPG/Zelios, Engagement del Muro y Verificados)
    const [
      verifiedCountRes,
      commentsCountRes,
      bookmarksCountRes,
      reactionsByTypeRes,
      notifsCountRes,
      rpgRowsRes,
      byElementRes,
      bySignRes
    ] = await Promise.all([
      db.prepare(`
        SELECT COUNT(*) as count FROM users u
        LEFT JOIN astral_profiles p ON p.user_id = u.id
        WHERE u.id NOT LIKE 'candidate_%'
          AND u.id NOT LIKE 'guide_%'
          AND u.id != 'zodia_bot'
          AND u.id != 'admin_zodia'
          AND (u.email IS NULL OR u.email NOT LIKE '%@zodia.eter')
          AND (COALESCE(u.is_verified, 0) = 1 OR COALESCE(p.is_verified, 0) = 1)
      `).first().catch(() => ({ count: 0 })),
      db.prepare(`SELECT COUNT(*) as count FROM feed_comments`).first().catch(() => ({ count: 0 })),
      db.prepare(`SELECT COUNT(*) as count FROM feed_bookmarks`).first().catch(() => ({ count: 0 })),
      db.prepare(`SELECT type, COUNT(*) as count FROM feed_reactions GROUP BY type`).all().catch(() => ({ results: [] })),
      db.prepare(`SELECT COUNT(*) as count FROM notifications`).first().catch(() => ({ count: 0 })),
      db.prepare(`
        SELECT
          r.user_id, r.level, r.exp, r.polvo_estelar, r.sign, r.element,
          r.max_house_cleared, r.extra_state,
          COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.name, ''), r.user_id) as name
        FROM rpg_profiles r
        LEFT JOIN users u ON u.id = r.user_id
        ORDER BY r.level DESC, r.exp DESC
        LIMIT 50
      `).all().catch(() => ({ results: [] })),
      db.prepare(`
        SELECT COALESCE(p.element, 'Sin definir') as element, COUNT(*) as count
        FROM users u
        LEFT JOIN astral_profiles p ON p.user_id = u.id
        WHERE u.id NOT LIKE 'candidate_%' AND u.id NOT LIKE 'guide_%'
          AND u.id != 'zodia_bot' AND u.id != 'admin_zodia'
          AND (u.email IS NULL OR u.email NOT LIKE '%@zodia.eter')
        GROUP BY p.element
        ORDER BY count DESC
      `).all().catch(() => ({ results: [] })),
      db.prepare(`
        SELECT COALESCE(p.sign, 'Sin calcular') as sign, COUNT(*) as count
        FROM users u
        LEFT JOIN astral_profiles p ON p.user_id = u.id
        WHERE u.id NOT LIKE 'candidate_%' AND u.id NOT LIKE 'guide_%'
          AND u.id != 'zodia_bot' AND u.id != 'admin_zodia'
          AND (u.email IS NULL OR u.email NOT LIKE '%@zodia.eter')
        GROUP BY p.sign
        ORDER BY count DESC
        LIMIT 6
      `).all().catch(() => ({ results: [] }))
    ]);

    const reactionsBreakdown = { love: 0, laugh: 0, fire: 0, resonate: 0, cosmos: 0 };
    let totalReactions = 0;
    for (const row of (reactionsByTypeRes?.results || [])) {
      const c = Number(row.count || 0);
      totalReactions += c;
      if (row.type in reactionsBreakdown) reactionsBreakdown[row.type] = c;
    }

    const rpgList = rpgRowsRes?.results || [];
    let totalZeliosClears = 0;
    let levelSum = 0;
    const topHeroes = rpgList.slice(0, 5).map(r => {
      let extra = {};
      try { extra = r.extra_state ? JSON.parse(r.extra_state) : {}; } catch {}
      const clears = Array.isArray(extra.zeliosClearedChapters) ? extra.zeliosClearedChapters.length : 0;
      return {
        user_id: r.user_id,
        name: r.name || 'Héroe',
        sign: r.sign || 'Cosmos',
        element: r.element || 'Éter',
        level: Number(r.level || 1),
        polvo: Number(r.polvo_estelar || 0),
        houses: Number(r.max_house_cleared || 0),
        zeliosClears: clears,
        streak: Number(extra.dailyStreak || 0)
      };
    });

    for (const r of rpgList) {
      levelSum += Number(r.level || 1);
      try {
        const extra = r.extra_state ? JSON.parse(r.extra_state) : {};
        if (Array.isArray(extra.zeliosClearedChapters)) {
          totalZeliosClears += extra.zeliosClearedChapters.length;
        }
      } catch {}
    }

    const recentUsers = (recentUsersRes?.results || []).map(u => ({
      ...u,
      image: resolveAstralImage(u, 'avatar'),
      is_verified: u.is_verified === 1 || u.is_verified === true
    }));

    const payload = JSON.stringify({
      totalUsers: usersCountRes?.count || 0,
      activeUsers: Math.max(0, (usersCountRes?.count || 0) - (bannedCountRes?.count || 0)),
      bannedUsers: bannedCountRes?.count || 0,
      verifiedUsers: verifiedCountRes?.count || 0,
      totalMatches: matchesCountRes?.count || 0,
      totalMessages: messagesCountRes?.count || 0,
      totalPosts: postsCountRes?.count || 0,
      activeStories: storiesCountRes?.count || 0,
      totalComments: commentsCountRes?.count || 0,
      totalBookmarks: bookmarksCountRes?.count || 0,
      totalReactions,
      reactionsBreakdown,
      totalNotifications: notifsCountRes?.count || 0,
      rpgPlayers: rpgList.length,
      avgHeroLevel: rpgList.length > 0 ? Math.round((levelSum / rpgList.length) * 10) / 10 : 0,
      totalZeliosClears,
      topHeroes,
      byElement: byElementRes?.results || [],
      bySign: bySignRes?.results || [],
      recentUsers
    });
    statsCache = { ts: Date.now(), payload };

    return new Response(payload, {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'X-Zodia-Cache': 'MISS' }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
