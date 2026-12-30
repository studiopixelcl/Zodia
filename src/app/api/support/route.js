import { NextResponse } from 'next/server';
import { getAuthUser, resolveUserId, resolveCanonicalUserId } from '../../../lib/auth-edge';
import { getDB } from '../../../lib/cloudflare';
import { ensureDatabaseSchema } from '../../../lib/db-init';
import { getClientIp, checkRateLimit, sanitizePlainText } from '../../../lib/security';

export const runtime = 'edge';

const ALLOWED_CATEGORIES = new Set(['general', 'bug', 'cuenta', 'sugerencia', 'seguridad']);

export async function GET(request) {
  const token = await getAuthUser(request);
  if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const db = await getDB();
  if (!db) return NextResponse.json({ tickets: [] });

  try {
    await ensureDatabaseSchema(db);
    const rawId = resolveUserId(token);
    const myId = (await resolveCanonicalUserId(db, token)) || rawId;
    const rows = await db.prepare(`
      SELECT id, category, subject, message, status, admin_reply, created_at, updated_at
      FROM support_tickets
      WHERE user_id IN (?, ?)
      ORDER BY created_at DESC
      LIMIT 20
    `).bind(myId, rawId).all();

    return NextResponse.json({ tickets: rows?.results || [] });
  } catch (err) {
    console.error('[GET /api/support] Error:', err);
    return NextResponse.json({ tickets: [] });
  }
}

export async function POST(request) {
  const token = await getAuthUser(request);
  if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const db = await getDB();
  if (!db) return NextResponse.json({ success: true, simulated: true });

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload inválido' }, { status: 400 });
  }

  try {
    await ensureDatabaseSchema(db);
    const rawId = resolveUserId(token);
    const myId = (await resolveCanonicalUserId(db, token)) || rawId;
    const rl = await checkRateLimit(db, `support:${myId}:${getClientIp(request)}`, 6, 900);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Enviaste varios tickets seguidos. Intenta en unos minutos.' }, { status: 429 });
    }

    const category = ALLOWED_CATEGORIES.has(body.category) ? body.category : 'general';
    const subject = sanitizePlainText(body.subject, 120);
    const message = sanitizePlainText(body.message, 1200);
    const email = sanitizePlainText(body.email || token.email || '', 120);

    if (subject.length < 3 || message.length < 10) {
      return NextResponse.json({ error: 'Escribe un asunto y describe brevemente tu consulta (mín. 10 caracteres).' }, { status: 400 });
    }

    await db.prepare(`
      INSERT INTO support_tickets (user_id, email, category, subject, message, status)
      VALUES (?, ?, ?, ?, ?, 'open')
    `).bind(myId, email, category, subject, message).run();

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[POST /api/support] Error:', err);
    return NextResponse.json({ error: 'No se pudo enviar tu solicitud.' }, { status: 500 });
  }
}
