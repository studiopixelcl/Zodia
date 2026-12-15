import { getEnvVar } from './cloudflare';

const DEV_FALLBACK_SECRET = 'zodia_dev_only_secret_change_in_prod';
const LEGACY_PASSWORD_SALT = 'zodia_astral_matrix_2026_salt';
const PBKDF2_ITERATIONS = 100000;

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toHex(bytes) {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return bytes;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function getHmacKey(secret) {
  const encoder = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

/**
 * Firma un payload de sesión con HMAC-SHA256 (formato: v1.<payloadB64Url>.<sigB64Url>)
 */
export async function signSessionToken(payload, ttlSeconds = 30 * 24 * 60 * 60) {
  const secret = await getEnvVar('NEXTAUTH_SECRET', DEV_FALLBACK_SECRET);
  const encoder = new TextEncoder();
  const fullPayload = {
    ...payload,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(fullPayload)));
  const key = await getHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(`v1.${payloadB64}`));
  const sigB64 = toBase64Url(new Uint8Array(sigBuffer));
  return `v1.${payloadB64}.${sigB64}`;
}

/**
 * Verifica un token firmado HMAC-SHA256 y devuelve el payload si es válido y no expiró.
 */
export async function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return null;

  const [, payloadB64, sigB64] = parts;
  try {
    const secret = await getEnvVar('NEXTAUTH_SECRET', DEV_FALLBACK_SECRET);
    const encoder = new TextEncoder();
    const key = await getHmacKey(secret);
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(`v1.${payloadB64}`));
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const parsed = JSON.parse(payloadJson);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.exp && Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildSessionCookieHeader(cookieName, signedToken, maxAgeSeconds = 30 * 24 * 60 * 60) {
  const isProd = typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
  const secureFlag = isProd ? '; Secure' : '';
  return `${cookieName}=${signedToken}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; SameSite=Lax${secureFlag}`;
}

export async function getAuthUser(request) {
  try {
    // 1. Verificar cookie HTTP next-auth.session-token firmada con HMAC-SHA256
    const cookieHeader = request.headers.get('cookie') || '';
    const match = cookieHeader.match(/(?:__Secure-)?next-auth\.session-token=([^;]+)/);
    if (match && match[1]) {
      let rawToken = match[1];
      try {
        rawToken = decodeURIComponent(match[1]);
      } catch {}

      const verified = await verifySessionToken(rawToken);
      if (verified) {
        return verified;
      }
    }

    // 2. Fallback a JWT oficial de NextAuth (si aplica)
    try {
      const secret = await getEnvVar('NEXTAUTH_SECRET', DEV_FALLBACK_SECRET);
      const { getToken } = await import('next-auth/jwt');
      const jwtToken = await getToken({ req: request, secret });
      return jwtToken;
    } catch {
      return null;
    }
  } catch {
    return null;
  }
}

export function resolveUserId(token) {
  if (!token) return null;
  return token.id ?? token.sub ?? token.email ?? null;
}

export async function resolveCanonicalUserId(db, token) {
  if (!token) return null;
  const rawId = token.id ?? token.sub ?? token.email ?? null;
  const rawEmail = token.email ? token.email.toLowerCase().trim() : '';

  if (db && (rawId || rawEmail)) {
    try {
      const user = await db.prepare(
        "SELECT id FROM users WHERE id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?))"
      ).bind(rawId, rawEmail).first();
      if (user?.id) return user.id;
    } catch {}
  }
  return rawId;
}

/**
 * Hashea una contraseña usando PBKDF2-HMAC-SHA256 con salt aleatorio por usuario.
 * Formato: pbkdf2$<iteraciones>$<saltHex>$<hashHex>
 */
export async function hashPassword(password) {
  if (!password) return '';
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(derivedBits))}`;
}

/**
 * Verifica una contraseña contra PBKDF2 (nuevo) o SHA-256 legacy (para migración transparente).
 */
export async function verifyPassword(password, storedHash) {
  if (!password || !storedHash) return false;

  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const iterations = parseInt(parts[1], 10);
    const saltHex = parts[2];
    const expectedHex = parts[3];
    if (!iterations || !saltHex || !expectedHex) return false;

    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: fromHex(saltHex), iterations, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    const computedHex = toHex(new Uint8Array(derivedBits));
    return timingSafeEqual(computedHex, expectedHex);
  }

  // Fallback legacy SHA-256 con salt estático
  const encoder = new TextEncoder();
  const data = encoder.encode(password + LEGACY_PASSWORD_SALT);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const computedLegacy = toHex(new Uint8Array(hashBuffer));
  return timingSafeEqual(computedLegacy, storedHash);
}
