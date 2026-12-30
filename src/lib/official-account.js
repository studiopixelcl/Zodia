import { SITE_NAME, SITE_SLOGAN } from './site-config';

export const OFFICIAL_ZODIA_ID = 'zodia_oficial';

/**
 * Asegura la cuenta oficial verificada "Zodia Oficial" y envía un único mensaje
 * de bienvenida real en Matches para cada nuevo usuario que completa su registro.
 * Es idempotente: no duplica mensajes ni resonancias si se llama más de una vez.
 */
export async function ensureOfficialWelcome(db, targetUserId, userName = 'Sintonizador', sign = 'Cosmos', element = 'Éter') {
  if (!db || !targetUserId || targetUserId === OFFICIAL_ZODIA_ID) return;

  try {
    // 1. Asegurar perfil oficial verificado en users y astral_profiles
    await db.prepare(`
      INSERT INTO users (id, email, name, nombre_actual, nombre_completo, image, avatar_url, status, is_verified, password_hash, plan_tier)
      VALUES (?, 'oficial@zodia.app', 'Zodia Oficial', 'Zodia Oficial', 'Zodia Oficial', '/zodia/assets/logo.png', '/zodia/assets/logo.png', 'active', 1, 'official_locked_account', 'plus')
      ON CONFLICT(id) DO UPDATE SET
        name = 'Zodia Oficial',
        nombre_actual = 'Zodia Oficial',
        is_verified = 1,
        status = 'active'
    `).bind(OFFICIAL_ZODIA_ID).run();

    await db.prepare(`
      INSERT INTO astral_profiles (user_id, birth_date, sign, element, life_path_number, archetype, bio, intent, location, is_verified, is_ghost_mode)
      VALUES (?, '2026-01-01', 'Acuario', 'Aire', 11, 'El Guía Estelar', 'Cuenta oficial verificada de Zodia. Novedades, soporte y bienvenidas cósmicas.', 'Comunidad Oficial', 'Todo el Cosmos', 1, 1)
      ON CONFLICT(user_id) DO NOTHING
    `).bind(OFFICIAL_ZODIA_ID).run();

    // 2. Verificar si ya existe un mensaje de bienvenida de Zodia Oficial para este usuario
    const alreadySent = await db.prepare(`
      SELECT id FROM messages WHERE sender_id = ? AND receiver_id = ? LIMIT 1
    `).bind(OFFICIAL_ZODIA_ID, targetUserId).first();

    if (alreadySent) return;

    // 3. Crear vínculo (resonance) y enviar bienvenida real
    const existingRes = await db.prepare(`
      SELECT id FROM resonances
      WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)
      LIMIT 1
    `).bind(OFFICIAL_ZODIA_ID, targetUserId, targetUserId, OFFICIAL_ZODIA_ID).first();

    if (!existingRes) {
      await db.prepare(`
        INSERT INTO resonances (user_a_id, user_b_id, score) VALUES (?, ?, 99)
      `).bind(OFFICIAL_ZODIA_ID, targetUserId).run();
    }

    const firstName = String(userName || 'Sintonizador').split(' ')[0];
    const welcomeText = `✨ ¡Bienvenido a ${SITE_NAME}, ${firstName}! (${SITE_SLOGAN}). Tu perfil de ${sign} (${element}) ya está activo. Explora tu Lectura del Día, conecta en Conectar, comparte en el Muro o entra a Zelios. Si necesitas ayuda, escríbenos desde Perfil → Soporte & Ayuda.`;

    await db.prepare(`
      INSERT INTO messages (sender_id, receiver_id, content, is_read, reactions)
      VALUES (?, ?, ?, 0, '{}')
    `).bind(OFFICIAL_ZODIA_ID, targetUserId, welcomeText).run();
  } catch (err) {
    console.warn('[ensureOfficialWelcome] Warning:', err?.message || err);
  }
}
