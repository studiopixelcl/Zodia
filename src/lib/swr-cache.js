"use client";

/**
 * Caché ligera Stale-While-Revalidate (memoria + sessionStorage) para que
 * Citas, Matches y Muro carguen al instante (0 ms) al cambiar de pestaña
 * mientras se actualizan silenciosamente en segundo plano.
 */
const memCache = new Map();

export function readSwrCache(key, maxAgeMs = 5 * 60 * 1000) {
  const now = Date.now();
  const inMem = memCache.get(key);
  if (inMem && now - inMem.ts < maxAgeMs) {
    return inMem.data;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(`zodia_swr_${key}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.ts === 'number' && now - parsed.ts < maxAgeMs) {
          memCache.set(key, parsed);
          return parsed.data;
        }
      }
    } catch {}
  }
  return null;
}

export function writeSwrCache(key, data) {
  const entry = { ts: Date.now(), data };
  memCache.set(key, entry);
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(`zodia_swr_${key}`, JSON.stringify(entry));
    } catch {
      // sessionStorage lleno: mantener al menos en memoria
    }
  }
}

export function invalidateSwrCache(prefix = '') {
  for (const k of Array.from(memCache.keys())) {
    if (!prefix || k.startsWith(prefix)) memCache.delete(k);
  }
  if (typeof window !== 'undefined') {
    try {
      const fullPrefix = `zodia_swr_${prefix}`;
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const storageKey = sessionStorage.key(i);
        if (storageKey && storageKey.startsWith(fullPrefix)) {
          sessionStorage.removeItem(storageKey);
        }
      }
    } catch {}
  }
}
