import { checkAdminSession } from '../../../../lib/admin-auth';
import { getDB } from '../../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../../lib/db-init';
import { logAdminAction } from '../../../../lib/admin-audit';
import { sendNotification } from '../../../../lib/push-notifications';

export const runtime = 'edge';

/**
 * GET /api/admin/rpg - Lista perfiles RPG/Zelios sincronizados en D1
 */
export async function GET(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  const db = await getDB();
  if (!db) {
    return new Response(JSON.stringify({ players: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    await ensureDatabaseSchema(db);
    const res = await db.prepare(`
      SELECT
        r.user_id, r.level, r.exp, r.exp_next, r.polvo_estelar,
        r.sign, r.element, r.max_house_cleared, r.pvp_rank, r.extra_state, r.updated_at,
        COALESCE(NULLIF(u.nombre_actual, ''), NULLIF(u.nombre_completo, ''), NULLIF(u.name, ''), u.email, r.user_id) AS name,
        u.email
      FROM rpg_profiles r
      LEFT JOIN users u ON u.id = r.user_id
      ORDER BY r.level DESC, r.exp DESC
      LIMIT 150
    `).all();

    const players = (res?.results || []).map(r => {
      let extra = {};
      try { extra = r.extra_state ? JSON.parse(r.extra_state) : {}; } catch {}
      return {
        user_id: r.user_id,
        name: r.name || 'Héroe',
        email: r.email || '',
        sign: r.sign || 'Cosmos',
        element: r.element || 'Éter',
        level: Number(r.level || 1),
        exp: Number(r.exp || 0),
        expNext: Number(r.exp_next || 150),
        polvoEstelar: Number(r.polvo_estelar || 0),
        maxHouseCleared: Number(r.max_house_cleared || 0),
        pvpRank: r.pvp_rank || 'Polvo Estelar I',
        zeliosClears: Array.isArray(extra.zeliosClearedChapters) ? extra.zeliosClearedChapters.length : 0,
        dailyStreak: Number(extra.dailyStreak || 0),
        companionsCount: Array.isArray(extra.zeliosCompanions) ? extra.zeliosCompanions.length : 0,
        potions: Number(extra.potions || 0),
        updated_at: r.updated_at
      };
    });

    return new Response(JSON.stringify({ players }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}

/**
 * POST /api/admin/rpg - Regalar Polvo Estelar (individual o global) o ajustar racha/nivel
 */
export async function POST(request) {
  if (!(await checkAdminSession(request))) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  try {
    const { action, userId, polvoAmount = 0, streakValue = null, levelValue = null, reason = '' } = await request.json();
    const db = await getDB();
    if (!db) return new Response(JSON.stringify({ success: true }), { status: 200 });

    await ensureDatabaseSchema(db);

    if (action === 'gift_all_polvo') {
      const amount = Math.max(1, Math.min(5000, Math.round(Number(polvoAmount) || 0)));
      const rows = await db.prepare(`SELECT user_id FROM rpg_profiles`).all();
      const ids = (rows?.results || []).map(r => r.user_id);

      await db.prepare(`UPDATE rpg_profiles SET polvo_estelar = COALESCE(polvo_estelar, 0) + ?, updated_at = CURRENT_TIMESTAMP`)
        .bind(amount)
        .run();

      // Notificar a cada jugador en lotes
      const notifs = ids.map(uid =>
        db.prepare(`INSERT INTO notifications (user_id, title, body, url, type, read) VALUES (?, ?, ?, '/zodia/zelios', 'astral', 0)`)
          .bind(uid, `🎁 Regalo Cósmico: +${amount} Polvo Estelar`, reason || 'Zodia Oficial te envió Polvo Estelar para Zelios y Chronicles.')
      );
      for (let i = 0; i < notifs.length; i += 50) {
        await db.batch(notifs.slice(i, i + 50));
      }

      await logAdminAction(db, {
        action: 'rpg_gift_all',
        targetType: 'rpg_profiles',
        details: `+${amount} Polvo Estelar a ${ids.length} jugadores. Motivo: ${reason || 'Evento/Marcha blanca'}`
      });

      return new Response(JSON.stringify({ success: true, count: ids.length, amount }), { status: 200 });
    }

    if (action === 'update_player' && userId) {
      const row = await db.prepare(`SELECT * FROM rpg_profiles WHERE user_id = ?`).bind(userId).first();
      if (!row) {
        return new Response(JSON.stringify({ error: 'Perfil RPG no encontrado' }), { status: 404 });
      }

      const deltaPolvo = Math.max(-5000, Math.min(10000, Math.round(Number(polvoAmount) || 0)));
      const nextPolvo = Math.max(0, Number(row.polvo_estelar || 0) + deltaPolvo);
      const nextLevel = levelValue !== null && Number(levelValue) >= 1 ? Math.min(99, Math.round(Number(levelValue))) : Number(row.level || 1);

      let extra = {};
      try { extra = row.extra_state ? JSON.parse(row.extra_state) : {}; } catch {}
      if (streakValue !== null && Number(streakValue) >= 0) {
        extra.dailyStreak = Math.min(365, Math.round(Number(streakValue)));
      }

      await db.prepare(`
        UPDATE rpg_profiles
        SET polvo_estelar = ?, level = ?, extra_state = ?, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `).bind(nextPolvo, nextLevel, JSON.stringify(extra), userId).run();

      if (deltaPolvo > 0) {
        await sendNotification({
          db,
          userId,
          title: `🎁 +${deltaPolvo} Polvo Estelar recibidos`,
          body: reason || 'Zodia Oficial te otorgó una recompensa para Zelios.',
          url: '/zodia/zelios',
          type: 'astral'
        }).catch(() => {});
      }

      await logAdminAction(db, {
        action: 'rpg_update_player',
        targetType: 'rpg_profile',
        targetId: userId,
        details: `Polvo ${deltaPolvo >= 0 ? '+' : ''}${deltaPolvo} (total ${nextPolvo}), Nv.${nextLevel}, Racha ${extra.dailyStreak ?? 0}d`
      });

      return new Response(JSON.stringify({ success: true, polvoEstelar: nextPolvo, level: nextLevel, dailyStreak: extra.dailyStreak ?? 0 }), { status: 200 });
    }

    return new Response(JSON.stringify({ error: 'Acción inválida' }), { status: 400 });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
