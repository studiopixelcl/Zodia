import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB } from '../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { sendNotification } from '../../../lib/push-notifications';
import { getBlockedUserIds, isPairBlocked } from '../../../lib/blocks';

export const runtime = 'edge';

const VALID_TYPES = new Set(['like', 'pass', 'superlike']);

export async function GET(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const db = await getDB();
  const myId = await resolveCanonicalUserId(db, token);
  const myRawId = resolveUserId(token);

  if (!db) {
    try {
      const { devStore } = await import('../../../lib/dev-store');
      const myInteractions = (devStore.interactions || []).filter(
        i => i.user_id === myId || i.user_id === myRawId
      );
      const swipedIds = myInteractions.map(i => i.target_id);
      const myMatches = (devStore.resonances || []).filter(
        r => r.user_a_id === myId || r.user_a_id === myRawId || r.user_b_id === myId || r.user_b_id === myRawId
      );
      const matchedSet = new Set(
        myMatches.map(r => (r.user_a_id === myId || r.user_a_id === myRawId ? r.user_b_id : r.user_a_id))
      );
      const incomingLikes = (devStore.interactions || []).filter(
        i =>
          (i.target_id === myId || i.target_id === myRawId) &&
          (i.type === 'like' || i.type === 'superlike') &&
          !matchedSet.has(i.user_id)
      );
      return NextResponse.json({
        swipedIds,
        matches: myMatches,
        incomingLikesCount: new Set(incomingLikes.map(i => i.user_id)).size
      });
    } catch {
      return NextResponse.json({ swipedIds: [], matches: [], incomingLikesCount: 0 });
    }
  }

  try {
    await ensureDatabaseSchema(db);

    const interactions = await db.prepare(`
      SELECT target_id, type, created_at FROM interactions 
      WHERE user_id IN (?, ?)
    `).bind(myId, myRawId).all();

    const swipedIds = Array.from(new Set((interactions.results || []).map(i => i.target_id)));

    // Obtener matches mutuos confirmados
    const dbMatches = await db.prepare(`
      SELECT 
        CASE WHEN user_a_id IN (?, ?) THEN user_b_id ELSE user_a_id END AS match_id,
        score, created_at
      FROM resonances
      WHERE user_a_id IN (?, ?) OR user_b_id IN (?, ?)
    `).bind(myId, myRawId, myId, myRawId, myId, myRawId).all();

    const matchedIds = new Set((dbMatches.results || []).map(m => m.match_id).filter(Boolean));
    const blockedIds = await getBlockedUserIds(db, myId, myRawId);

    // Contar cuántos sintonizadores reales nos dieron Like o Superlike y aún no son Match
    const incomingRows = await db.prepare(`
      SELECT DISTINCT i.user_id
      FROM interactions i
      INNER JOIN users u ON u.id = i.user_id
      WHERE i.target_id IN (?, ?)
        AND i.type IN ('like', 'superlike')
        AND i.user_id NOT IN (?, ?)
        AND COALESCE(u.status, 'active') = 'active'
    `).bind(myId, myRawId, myId, myRawId).all().catch(() => ({ results: [] }));

    const pendingIncoming = (incomingRows.results || []).filter(r => !matchedIds.has(r.user_id) && !blockedIds.has(r.user_id));

    // Límite diario de Superlikes: 1 gratis/día, +1 bonus si tiene racha RPG >= 3 días
    const [usedRes, streakRow] = await Promise.all([
      db.prepare(`
        SELECT COUNT(*) AS cnt FROM interactions
        WHERE user_id IN (?, ?) AND type = 'superlike' AND date(created_at) = date('now')
      `).bind(myId, myRawId).first().catch(() => ({ cnt: 0 })),
      db.prepare(`SELECT streak FROM rpg_profiles WHERE user_id IN (?, ?) LIMIT 1`).bind(myId, myRawId).first().catch(() => null)
    ]);
    const superlikesLimit = Number(streakRow?.streak || 0) >= 3 ? 2 : 1;
    const superlikesUsed = Number(usedRes?.cnt || 0);

    return NextResponse.json({
      swipedIds,
      matches: dbMatches.results || [],
      incomingLikesCount: pendingIncoming.length,
      superlikesLimit,
      superlikesRemaining: Math.max(0, superlikesLimit - superlikesUsed)
    });
  } catch (err) {
    console.error("Error al consultar interacciones:", err);
    return NextResponse.json({ swipedIds: [], matches: [], incomingLikesCount: 0, superlikesLimit: 1, superlikesRemaining: 1 });
  }
}

export async function POST(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const db = await getDB();
  const myId = await resolveCanonicalUserId(db, token);
  const myRawId = resolveUserId(token);

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }

  const { targetUserId, type = 'like', note = '', promptRef = '' } = body;
  const cleanNote = typeof note === 'string' ? note.trim().slice(0, 200) : '';
  const cleanPromptRef = typeof promptRef === 'string' ? promptRef.trim().slice(0, 120) : '';
  if (!targetUserId) {
    return NextResponse.json({ error: "targetUserId es requerido." }, { status: 400 });
  }
  if (!VALID_TYPES.has(type)) {
    return NextResponse.json({ error: "Tipo de interacción no válido." }, { status: 400 });
  }

  let actualTargetId = targetUserId;
  let targetUserRow = null;
  if (db) {
    await ensureDatabaseSchema(db);
    targetUserRow = await db.prepare(
      "SELECT id, name, nombre_actual, email FROM users WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))"
    ).bind(targetUserId, targetUserId.toLowerCase().trim()).first().catch(() => null);
    if (targetUserRow?.id) actualTargetId = targetUserRow.id;
  }

  if (actualTargetId === myId || actualTargetId === myRawId) {
    return NextResponse.json({ error: "No puedes interactuar con tu propio perfil." }, { status: 400 });
  }

  if (db && await isPairBlocked(db, myId, actualTargetId, myRawId, targetUserId)) {
    return NextResponse.json({ error: "Interacción no disponible para este perfil." }, { status: 403 });
  }

  let isMatch = false;

  if (!db) {
    try {
      const { devStore } = await import('../../../lib/dev-store');
      devStore.interactions = (devStore.interactions || []).filter(
        i => !((i.user_id === myId || i.user_id === myRawId) && (i.target_id === actualTargetId || i.target_id === targetUserId))
      );
      devStore.interactions.push({
        user_id: myId,
        target_id: actualTargetId,
        type,
        created_at: new Date().toISOString()
      });

      if (type === 'like' || type === 'superlike') {
        const reverse = devStore.interactions.find(
          i =>
            (i.user_id === actualTargetId || i.user_id === targetUserId) &&
            (i.target_id === myId || i.target_id === myRawId) &&
            (i.type === 'like' || i.type === 'superlike')
        );
        if (reverse) {
          isMatch = true;
          const exists = (devStore.resonances || []).some(
            r =>
              (r.user_a_id === myId && r.user_b_id === actualTargetId) ||
              (r.user_a_id === actualTargetId && r.user_b_id === myId)
          );
          if (!exists) {
            devStore.resonances.push({
              user_a_id: myId,
              user_b_id: actualTargetId,
              score: type === 'superlike' ? 98 : 88,
              created_at: new Date().toISOString()
            });
          }
        }
      }
    } catch {}

    return NextResponse.json({
      success: true,
      targetUserId: actualTargetId,
      type,
      isMatch
    });
  }

  // Persistir en D1
  try {
    // Actualizar última actividad del usuario actual sin bloquear
    db.prepare(`UPDATE users SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(myId).run().catch(() => {});

    // Verificar cuota diaria real para Superlike (1 gratis/día, 2 si racha >= 3d)
    if (type === 'superlike') {
      const [usedRes, streakRow] = await Promise.all([
        db.prepare(`
          SELECT COUNT(*) AS cnt FROM interactions
          WHERE user_id IN (?, ?) AND type = 'superlike' AND date(created_at) = date('now')
        `).bind(myId, myRawId).first().catch(() => ({ cnt: 0 })),
        db.prepare(`SELECT streak FROM rpg_profiles WHERE user_id IN (?, ?) LIMIT 1`).bind(myId, myRawId).first().catch(() => null)
      ]);
      const superlikesLimit = Number(streakRow?.streak || 0) >= 3 ? 2 : 1;
      const superlikesUsed = Number(usedRes?.cnt || 0);
      if (superlikesUsed >= superlikesLimit) {
        return NextResponse.json(
          {
            error: superlikesLimit < 2
              ? 'Ya usaste tu Superlike de hoy. Con racha de 3 días desbloqueas 2 diarios.'
              : 'Ya usaste tus 2 Superlikes de hoy. Vuelve mañana para más.',
            code: 'SUPERLIKE_LIMIT',
            superlikesLimit,
            superlikesRemaining: 0
          },
          { status: 429 }
        );
      }
    }

    // Eliminar interacción previa con ese mismo usuario para evitar duplicados y permitir actualizar pass -> like
    await db.prepare(`
      DELETE FROM interactions
      WHERE user_id IN (?, ?) AND target_id IN (?, ?)
    `).bind(myId, myRawId, actualTargetId, targetUserId).run();

    await db.prepare(`
      INSERT INTO interactions (user_id, target_id, type, note, prompt_ref)
      VALUES (?, ?, ?, ?, ?)
    `).bind(myId, actualTargetId, type, cleanNote, cleanPromptRef).run();

    if (type === 'like' || type === 'superlike') {
      // Verificar si el otro usuario ya nos dio like o superlike en D1
      const reverseLike = await db.prepare(`
        SELECT id, type, note, prompt_ref FROM interactions
        WHERE user_id IN (?, ?) AND target_id IN (?, ?) AND type IN ('like', 'superlike')
      `).bind(actualTargetId, targetUserId, myId, myRawId).first();

      if (reverseLike) {
        isMatch = true;

        // Registrar en resonances si no existe ya
        const existingRes = await db.prepare(`
          SELECT id FROM resonances
          WHERE (user_a_id IN (?, ?) AND user_b_id IN (?, ?)) 
             OR (user_a_id IN (?, ?) AND user_b_id IN (?, ?))
        `).bind(
          myId, myRawId, actualTargetId, targetUserId,
          actualTargetId, targetUserId, myId, myRawId
        ).first();

        if (!existingRes) {
          const matchScore = (type === 'superlike' || reverseLike.type === 'superlike') ? 98 : 88;
          await db.prepare(`
            INSERT INTO resonances (user_a_id, user_b_id, score)
            VALUES (?, ?, ?)
          `).bind(myId, actualTargetId, matchScore).run();
        }

        // Si alguno dejó una nota al dar Like, abrir el chat automáticamente con esa nota
        if (cleanNote) {
          const msgBody = cleanPromptRef
            ? `✨ Respondiendo a "${cleanPromptRef}": ${cleanNote}`
            : cleanNote;
          await db.prepare(`
            INSERT INTO messages (sender_id, receiver_id, content, is_read, reactions)
            VALUES (?, ?, ?, 0, '{}')
          `).bind(myId, actualTargetId, msgBody).run().catch(() => {});
        }

        // Emitir notificaciones de Match Cósmico
        const meUser = await db.prepare("SELECT name, nombre_actual FROM users WHERE id = ?").bind(myId).first().catch(() => null);
        const myName = meUser?.nombre_actual || meUser?.name || token.name || 'Alguien';
        const targetName = targetUserRow?.nombre_actual || targetUserRow?.name || 'Tu match';

        await sendNotification({
          db,
          userId: actualTargetId,
          title: '¡Nueva Resonancia Cósmica! ✨',
          body: `${myName} ha sintonizado contigo en el Éter. ¡Hicieron Match!`,
          url: `/zodia/dashboard?tab=vinculos&userId=${myId}`,
          type: 'match'
        });

        await sendNotification({
          db,
          userId: myId,
          title: '¡Nueva Resonancia Cósmica! ✨',
          body: `Has conectado con ${targetName} en Zodia.`,
          url: `/zodia/dashboard?tab=vinculos&userId=${actualTargetId}`,
          type: 'match'
        });
      } else {
        // Si aún no es match mutuo, avisar al destinatario del nuevo Like o Superlike (incluyendo nota si dejó una)
        const meUser = await db.prepare("SELECT name, nombre_actual FROM users WHERE id = ?").bind(myId).first().catch(() => null);
        const myName = meUser?.nombre_actual || meUser?.name || token.name || 'Alguien';
        const notePreview = cleanNote ? `: "${cleanNote.slice(0, 80)}"` : '';

        await sendNotification({
          db,
          userId: actualTargetId,
          title: type === 'superlike' ? '¡Superlike Cósmico! ⭐' : (cleanNote ? '¡Like con nota! 💬' : '¡Nueva Sintonía Astral! ✨'),
          body: type === 'superlike'
            ? `${myName} te envió un Superlike${notePreview}.`
            : `A ${myName} le gustó tu energía${notePreview}.`,
          url: `/zodia/dashboard?tab=eter`,
          type: 'like'
        });
      }
    }
  } catch (err) {
    console.error("Error al persistir interacción en D1:", err);
  }

  return NextResponse.json({
    success: true,
    targetUserId: actualTargetId,
    type,
    isMatch,
    matchedUser: isMatch ? targetUserRow : null,
    candidate: isMatch ? targetUserRow : null
  });
}

/**
 * DELETE /api/interactions
 * - ?targetUserId=<id>: revierte (Rewind) la última interacción con ese perfil si aún no es Match.
 * - ?action=reset_passes: limpia todos los descartes ('pass') del usuario para volver a explorar perfiles.
 */
export async function DELETE(request) {
  const token = await getAuthUser(request);
  if (!token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action');
  const targetUserId = searchParams.get('targetUserId');

  const db = await getDB();
  const myId = await resolveCanonicalUserId(db, token);
  const myRawId = resolveUserId(token);

  if (!db) {
    try {
      const { devStore } = await import('../../../lib/dev-store');
      if (action === 'reset_passes') {
        devStore.interactions = (devStore.interactions || []).filter(
          i => !((i.user_id === myId || i.user_id === myRawId) && i.type === 'pass')
        );
        return NextResponse.json({ success: true, action: 'reset_passes' });
      }
      if (targetUserId) {
        devStore.interactions = (devStore.interactions || []).filter(
          i => !((i.user_id === myId || i.user_id === myRawId) && i.target_id === targetUserId)
        );
        return NextResponse.json({ success: true, rewoundUserId: targetUserId });
      }
    } catch {}
    return NextResponse.json({ success: true });
  }

  try {
    await ensureDatabaseSchema(db);

    if (action === 'reset_passes') {
      const res = await db.prepare(`
        DELETE FROM interactions
        WHERE user_id IN (?, ?) AND type = 'pass'
      `).bind(myId, myRawId).run();

      return NextResponse.json({
        success: true,
        action: 'reset_passes',
        cleared: res?.meta?.changes ?? 0
      });
    }

    if (!targetUserId) {
      return NextResponse.json({ error: "targetUserId o action=reset_passes requerido." }, { status: 400 });
    }

    let actualTargetId = targetUserId;
    const targetRow = await db.prepare(
      "SELECT id FROM users WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))"
    ).bind(targetUserId, targetUserId.toLowerCase().trim()).first().catch(() => null);
    if (targetRow?.id) actualTargetId = targetRow.id;

    // No deshacer si ya existe un Match mutuo consolidado en resonances
    const existingMatch = await db.prepare(`
      SELECT id FROM resonances
      WHERE (user_a_id IN (?, ?) AND user_b_id IN (?, ?))
         OR (user_a_id IN (?, ?) AND user_b_id IN (?, ?))
    `).bind(
      myId, myRawId, actualTargetId, targetUserId,
      actualTargetId, targetUserId, myId, myRawId
    ).first().catch(() => null);

    if (existingMatch) {
      return NextResponse.json({ error: "No se puede deshacer un Match ya confirmado." }, { status: 409 });
    }

    await db.prepare(`
      DELETE FROM interactions
      WHERE user_id IN (?, ?) AND target_id IN (?, ?)
    `).bind(myId, myRawId, actualTargetId, targetUserId).run();

    return NextResponse.json({
      success: true,
      rewoundUserId: actualTargetId
    });
  } catch (err) {
    console.error("Error en DELETE /api/interactions:", err);
    return NextResponse.json({ error: "No se pudo revertir la interacción." }, { status: 500 });
  }
}
