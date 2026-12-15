import { getEnvVar } from './cloudflare';
import { signSessionToken, verifySessionToken } from './auth-edge';

export const ADMIN_COOKIE_NAME = 'zodia_admin_token';

async function getAdminCredentials() {
  const user = await getEnvVar('ADMIN_USER', 'admin');
  const pass = await getEnvVar('ADMIN_PASSWORD', 'studiopixel2026!');
  return { user, pass };
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Valida si las credenciales coinciden con las del administrador
 */
export async function verifyAdminCredentials(username, password) {
  if (!username || !password) return false;
  const { user, pass } = await getAdminCredentials();
  return timingSafeEqual(username.trim(), user) && timingSafeEqual(password.trim(), pass);
}

/**
 * Verifica si la solicitud entrante tiene una cookie de administrador firmada y válida
 */
export async function checkAdminSession(request) {
  try {
    const cookieHeader = request.headers.get('cookie') || '';
    const match = cookieHeader.match(new RegExp(`${ADMIN_COOKIE_NAME}=([^;]+)`));
    if (!match || !match[1]) return false;

    const token = decodeURIComponent(match[1]);
    const payload = await verifySessionToken(token);
    if (!payload) return false;

    const { user } = await getAdminCredentials();
    return payload.role === 'zodia_master_admin' && payload.user === user;
  } catch {
    return false;
  }
}

/**
 * Genera el token firmado de sesión de administrador (8 horas)
 */
export async function createAdminSessionPayload() {
  const { user } = await getAdminCredentials();
  return signSessionToken({
    role: 'zodia_master_admin',
    user,
  }, 8 * 60 * 60);
}
