/**
 * Utilidades de seguridad anti-bot compatibles con Cloudflare Edge Runtime:
 * 1) Rate limiting persistente en D1 (rate_limits).
 * 2) Verificación canónica de Cloudflare Turnstile (siteverify server-side).
 */

async function getEnvVar(name) {
  if (process.env[name]) return process.env[name];
  try {
    const { getRequestContext } = await import('@cloudflare/next-on-pages');
    return getRequestContext()?.env?.[name] || null;
  } catch {
    return null;
  }
}

export function getClientIp(request) {
  if (!request?.headers) return 'unknown';
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const xff = request.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return 'unknown';
}

/**
 * Control de tasa de peticiones en D1.
 * Retorna { allowed: true } o { allowed: false, retryAfter }.
 */
export async function checkRateLimit(db, bucketKey, maxHits = 20, windowSeconds = 900) {
  if (!db || !bucketKey) return { allowed: true, remaining: maxHits };

  const now = Math.floor(Date.now() / 1000);
  const resetAt = now + windowSeconds;
  const safeKey = String(bucketKey).slice(0, 140);

  try {
    const row = await db.prepare(`SELECT count, reset_at FROM rate_limits WHERE bucket_key = ?`).bind(safeKey).first();

    if (!row || Number(row.reset_at) <= now) {
      await db.prepare(`
        INSERT INTO rate_limits (bucket_key, count, reset_at)
        VALUES (?, 1, ?)
        ON CONFLICT(bucket_key) DO UPDATE SET count = 1, reset_at = excluded.reset_at
      `).bind(safeKey, resetAt).run();
      return { allowed: true, remaining: maxHits - 1 };
    }

    const nextCount = Number(row.count || 0) + 1;
    if (nextCount > maxHits) {
      return {
        allowed: false,
        remaining: 0,
        retryAfter: Math.max(1, Number(row.reset_at) - now)
      };
    }

    await db.prepare(`UPDATE rate_limits SET count = ? WHERE bucket_key = ?`).bind(nextCount, safeKey).run();
    return { allowed: true, remaining: Math.max(0, maxHits - nextCount) };
  } catch {
    // No bloquear tráfico legítimo si la tabla aún no fue migrada
    return { allowed: true, remaining: maxHits };
  }
}

/**
 * Verificación server-side canónica de Cloudflare Turnstile.
 * - Si TURNSTILE_SECRET NO está configurado aún, omite el chequeo para no bloquear
 *   usuarios durante marcha blanca (la app sigue protegida por rate limit en D1).
 * - Si TURNSTILE_SECRET SÍ está configurado, falla cerrado (ok: false) ante cualquier
 *   token ausente, inválido, acción distinta o hostname no permitido.
 */
export async function verifyTurnstileToken(request, token, expectedAction) {
  const secret = await getEnvVar('TURNSTILE_SECRET');
  if (!secret) {
    return { ok: true, skipped: true };
  }

  const hostnamesRaw = (await getEnvVar('TURNSTILE_HOSTNAMES')) || '';
  const allowedHostnames = new Set(
    hostnamesRaw
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean)
  );

  if (typeof token !== 'string' || token.length === 0 || token.length > 2048 || allowedHostnames.size === 0) {
    return { ok: false, reason: 'Verificación anti-bot requerida.' };
  }

  try {
    const body = new URLSearchParams({
      secret,
      response: token,
      remoteip: getClientIp(request)
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body
    });
    if (!res.ok) return { ok: false, reason: 'No se pudo verificar seguridad.' };
    const result = await res.json();
    if (
      !result?.success ||
      (expectedAction && result.action !== expectedAction) ||
      !allowedHostnames.has(result.hostname)
    ) {
      return { ok: false, reason: 'Verificación anti-bot rechazada.' };
    }
    return { ok: true, skipped: false };
  } catch {
    return { ok: false, reason: 'No se pudo completar la verificación anti-bot.' };
  }
}

export function sanitizePlainText(input, maxLen = 500) {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}
