import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB } from '../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../lib/db-init';

export const runtime = 'edge';

/**
 * GET /api/reports - Lista IDs de usuarios bloqueados por el usuario actual
 */
export async function GET(request) {
  const token = await getAuthUser(request);
  if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const db = await getDB();
  if (!db) return NextResponse.json({ blockedIds: [] });

  try {
    await ensureDatabaseSchema(db);
    const rawId = resolveUserId(token);
    const myId = (await resolveCanonicalUserId(db, token)) || rawId;
    const rows = await db.prepare(`SELECT blocked_id FROM user_blocks WHERE blocker_id IN (?, ?)`).bind(myId, rawId).all();
    return NextResponse.json({
      blockedIds: (rows?.results || []).map(r => r.blocked_id)
    });
  } catch (err) {
    console.error('[GET /api/reports] Error:', err);
    return NextResponse.json({ blockedIds: [] });
  }
}

/**
 * POST /api/reports - Enviar un reporte de seguridad y/o bloquear a un usuario
 */
export async function POST(request) {
  const token = await getAuthUser(request);
  if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload inválido' }, { status: 400 });
  }

  const { action = 'report', targetType = 'user', targetId, targetUserId = null, reason, details = '', alsoBlock = false } = body;
  const db = await getDB();
  const rawId = resolveUserId(token);

  if (!db) {
    return NextResponse.json({ success: true });
  }

  try {
    await ensureDatabaseSchema(db);
    const myId = (await resolveCanonicalUserId(db, token)) || rawId;

    if (action === 'block' && targetUserId) {
      await db.prepare(`INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?)`).bind(myId, targetUserId).run();
      return NextResponse.json({ success: true, blocked: true });
    }

    if (action === 'unblock' && targetUserId) {
      await db.prepare(`DELETE FROM user_blocks WHERE blocker_id IN (?, ?) AND blocked_id = ?`).bind(myId, rawId, targetUserId).run();
      return NextResponse.json({ success: true, blocked: false });
    }

    if (!targetId || !reason) {
      return NextResponse.json({ error: 'targetId y reason son requeridos' }, { status: 400 });
    }

    const allowedTypes = new Set(['user', 'post', 'comment', 'message']);
    const safeType = allowedTypes.has(targetType) ? targetType : 'user';

    await db.prepare(`
      INSERT INTO user_reports (reporter_id, target_type, target_id, target_user_id, reason, details, status)
      VALUES (?, ?, ?, ?, ?, ?, 'pending')
    `).bind(
      myId,
      safeType,
      String(targetId),
      targetUserId ? String(targetUserId) : null,
      String(reason).slice(0, 100),
      String(details || '').slice(0, 500)
    ).run();

    if (alsoBlock && targetUserId && targetUserId !== myId) {
      await db.prepare(`INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?)`).bind(myId, targetUserId).run();
    }

    return NextResponse.json({ success: true, reported: true, blocked: Boolean(alsoBlock && targetUserId) });
  } catch (err) {
    console.error('[POST /api/reports] Error:', err);
    return NextResponse.json({ error: 'No se pudo enviar el reporte.' }, { status: 500 });
  }
}
