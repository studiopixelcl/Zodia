/**
 * Comparación en tiempo constante compatible con Cloudflare Workers, Node y navegadores
 * (sin depender de `node:crypto`).
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  const maxLen = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;

  for (let i = 0; i < maxLen; i++) {
    const ba = i < bufA.length ? bufA[i] : 0;
    const bb = i < bufB.length ? bufB[i] : 0;
    diff |= ba ^ bb;
  }

  return diff === 0;
}

/**
 * Extrae el token recibido en `x-live-secret` o en `Authorization: Bearer <token>`.
 */
export function extractLiveSecret(headers: Headers): string | null {
  const direct = headers.get("x-live-secret")?.trim();
  if (direct) return direct;

  const auth = headers.get("authorization")?.trim();
  if (!auth) return null;

  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() || null : null;
}

/**
 * Valida la autorización del webhook `/api/arena/live`.
 * Si `configuredSecret` no está definido o está vacío, permite pruebas locales en modo abierto.
 */
export function isAuthorizedLiveRequest(
  headers: Headers,
  configuredSecret: string | undefined
): boolean {
  const expected = configuredSecret?.trim();
  if (!expected) return true;

  const provided = extractLiveSecret(headers);
  if (!provided) return false;

  return constantTimeEqual(provided, expected);
}
