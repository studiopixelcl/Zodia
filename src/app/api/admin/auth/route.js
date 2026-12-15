import { ADMIN_COOKIE_NAME, verifyAdminCredentials, createAdminSessionPayload, checkAdminSession } from '../../../../lib/admin-auth';
import { buildSessionCookieHeader } from '../../../../lib/auth-edge';

export const runtime = 'edge';

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map();

function getClientKey(request) {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

/**
 * GET /api/admin/auth - Verificar estado de sesión del administrador
 */
export async function GET(request) {
  const isAuth = await checkAdminSession(request);
  return new Response(JSON.stringify({ authenticated: isAuth }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}

/**
 * POST /api/admin/auth - Iniciar sesión de administrador con protección anti fuerza bruta
 */
export async function POST(request) {
  try {
    const clientKey = getClientKey(request);
    const now = Date.now();
    const record = loginAttempts.get(clientKey);

    if (record && record.count >= MAX_ATTEMPTS && now < record.resetAt) {
      const waitMinutes = Math.max(1, Math.ceil((record.resetAt - now) / 60000));
      return new Response(JSON.stringify({
        error: `Demasiados intentos fallidos. Intenta nuevamente en ${waitMinutes} min.`
      }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      return new Response(JSON.stringify({ error: 'Payload inválido' }), { status: 400 });
    }

    const { username, password } = body;
    if (!(await verifyAdminCredentials(username, password))) {
      const nextCount = (!record || now >= record.resetAt) ? 1 : record.count + 1;
      loginAttempts.set(clientKey, {
        count: nextCount,
        resetAt: (!record || now >= record.resetAt) ? now + WINDOW_MS : record.resetAt
      });

      return new Response(JSON.stringify({ error: 'Credenciales de administrador incorrectas' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    loginAttempts.delete(clientKey);

    const token = await createAdminSessionPayload();
    const headers = new Headers();
    headers.set('Content-Type', 'application/json');
    headers.append(
      'Set-Cookie',
      buildSessionCookieHeader(ADMIN_COOKIE_NAME, token, 28800)
    );

    return new Response(JSON.stringify({ success: true, url: '/zodia/admin' }), {
      status: 200,
      headers
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}

/**
 * DELETE /api/admin/auth - Cerrar sesión de administrador
 */
export async function DELETE() {
  const headers = new Headers();
  headers.set('Content-Type', 'application/json');
  headers.append('Set-Cookie', `${ADMIN_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
  return new Response(JSON.stringify({ success: true, url: '/zodia/admin/login' }), {
    status: 200,
    headers
  });
}
