import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId } from '../../../../lib/auth-edge';
import { ensureDatabaseSchema } from '../../../../lib/db-init';

export const runtime = 'edge';

async function getDB() {
  try {
    const { getRequestContext } = await import('@cloudflare/next-on-pages');
    return getRequestContext()?.env?.DB ?? null;
  } catch {
    return null;
  }
}

/**
 * GET /api/rpg/profile
 * Obtiene el perfil RPG del usuario autenticado guardado en D1
 */
export async function GET(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const userId = resolveUserId(token);
  const db = await getDB();

  if (!db) {
    return NextResponse.json({ success: true, fromCloud: false, message: 'Entorno local / memoria' });
  }

  try {
    await ensureDatabaseSchema(db);
    const row = await db.prepare('SELECT * FROM rpg_profiles WHERE user_id = ?').bind(userId).first();

    if (!row) {
      return NextResponse.json({ exists: false });
    }

    let extraState = {};
    if (row.extra_state) {
      try {
        const parsed = typeof row.extra_state === 'string' ? JSON.parse(row.extra_state) : row.extra_state;
        if (parsed && typeof parsed === 'object') extraState = parsed;
      } catch {
        extraState = {};
      }
    }

    return NextResponse.json({
      exists: true,
      fromCloud: true,
      profile: {
        ...extraState,
        level: row.level,
        exp: row.exp,
        expNext: row.exp_next,
        polvoEstelar: row.polvo_estelar,
        sign: row.sign,
        element: row.element,
        maxHouseCleared: row.max_house_cleared,
        pvpRank: row.pvp_rank,
        equipped: {
          weapon: row.equipped_weapon ? JSON.parse(row.equipped_weapon) : null,
          armor: row.equipped_armor ? JSON.parse(row.equipped_armor) : null,
          relic: row.equipped_relic ? JSON.parse(row.equipped_relic) : null,
        },
        inventory: row.inventory ? JSON.parse(row.inventory) : []
      }
    });
  } catch (err) {
    console.error('Error al obtener perfil RPG de D1:', err);
    return NextResponse.json({ error: 'Error de base de datos' }, { status: 500 });
  }
}

/**
 * POST /api/rpg/profile
 * Guarda o actualiza el perfil RPG del usuario en D1
 */
export async function POST(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const userId = resolveUserId(token);
  const body = await request.json();
  const db = await getDB();

  if (!db) {
    return NextResponse.json({ success: true, fromCloud: false });
  }

  try {
    await ensureDatabaseSchema(db);

    const level = body.level || 1;
    const exp = body.exp ?? 0;
    const expNext = body.expNext ?? body.exp_next ?? 150;
    const polvoEstelar = body.polvoEstelar ?? body.polvo_estelar ?? 0;
    const sign = body.sign || 'Aries';
    const element = body.element || 'Fuego';
    const maxHouse = body.maxHouseCleared ?? body.max_house_cleared ?? 0;
    const pvpRank = body.pvpRank ?? body.pvp_rank ?? 'Polvo Estelar I';

    const eqWeaponRaw = body.equipped?.weapon ?? body.equipped_weapon ?? null;
    const eqArmorRaw = body.equipped?.armor ?? body.equipped_armor ?? null;
    const eqRelicRaw = body.equipped?.relic ?? body.equipped_relic ?? null;
    const eqWeapon = eqWeaponRaw ? JSON.stringify(eqWeaponRaw) : null;
    const eqArmor = eqArmorRaw ? JSON.stringify(eqArmorRaw) : null;
    const eqRelic = eqRelicRaw ? JSON.stringify(eqRelicRaw) : null;
    const inventoryStr = JSON.stringify(body.inventory || []);

    // Persistir campos extendidos de racha, misiones diarias, capítulos de Zelios, compañeros gacha, consumibles y mascotas
    const existingRow = await db.prepare('SELECT extra_state FROM rpg_profiles WHERE user_id = ?').bind(userId).first().catch(() => null);
    let prevExtra = {};
    if (existingRow?.extra_state) {
      try {
        prevExtra = JSON.parse(existingRow.extra_state) || {};
      } catch {
        prevExtra = {};
      }
    }

    const extraKeys = [
      'dailyStreak',
      'lastDailyClaimDate',
      'lastFirstWinDate',
      'dailyQuests',
      'dailyQuestsDate',
      'dailyMasterChestClaimed',
      'zeliosClearedChapters',
      'zeliosCompanions',
      'activeCompanionId',
      'zeliosGachaPity',
      'consumables',
      'potions',
      'pvpPoints',
      'equippedSkills',
      'pets',
      'activePetId',
      'maxTowerFloor',
      'eclipseCleared',
      'zeliosTreeNodes',
      'zeliosPetEgg',
      'zeliosGatheringClaims',
      'zeliosFriendCompanions',
    ];
    const nextExtra = { ...prevExtra };
    const sourceExtra = body.extraState && typeof body.extraState === 'object' ? { ...body, ...body.extraState } : body;
    for (const k of extraKeys) {
      if (sourceExtra[k] !== undefined) {
        nextExtra[k] = sourceExtra[k];
      }
    }
    const extraStateStr = JSON.stringify(nextExtra);

    await db.prepare(`
      INSERT INTO rpg_profiles (
        user_id, level, exp, exp_next, polvo_estelar, sign, element,
        max_house_cleared, pvp_rank, equipped_weapon, equipped_armor, equipped_relic, inventory, extra_state, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id) DO UPDATE SET
        level = excluded.level,
        exp = excluded.exp,
        exp_next = excluded.exp_next,
        polvo_estelar = excluded.polvo_estelar,
        max_house_cleared = excluded.max_house_cleared,
        pvp_rank = excluded.pvp_rank,
        equipped_weapon = excluded.equipped_weapon,
        equipped_armor = excluded.equipped_armor,
        equipped_relic = excluded.equipped_relic,
        inventory = excluded.inventory,
        extra_state = excluded.extra_state,
        updated_at = CURRENT_TIMESTAMP
    `).bind(
      userId, level, exp, expNext, polvoEstelar, sign, element,
      maxHouse, pvpRank, eqWeapon, eqArmor, eqRelic, inventoryStr, extraStateStr
    ).run();

    return NextResponse.json({ success: true, fromCloud: true });
  } catch (err) {
    console.error('Error al guardar perfil RPG en D1:', err);
    return NextResponse.json({ error: 'Error al sincronizar' }, { status: 500 });
  }
}
