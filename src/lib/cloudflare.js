/**
 * cloudflare.js
 * Helpers centralizados para acceder a bindings y variables de entorno de Cloudflare Pages / Workers.
 */

export async function getCloudflareEnv() {
  try {
    const { getRequestContext } = await import('@cloudflare/next-on-pages');
    return getRequestContext()?.env ?? null;
  } catch {
    return null;
  }
}

export async function getDB() {
  const env = await getCloudflareEnv();
  return env?.DB ?? null;
}

export async function getR2Bucket() {
  const env = await getCloudflareEnv();
  return env?.BUCKET ?? null;
}

export async function getEnvVar(name, fallback = '') {
  const env = await getCloudflareEnv();
  if (env && typeof env[name] === 'string' && env[name].length > 0) {
    return env[name];
  }
  if (typeof process !== 'undefined' && process.env && process.env[name]) {
    return process.env[name];
  }
  return fallback;
}
