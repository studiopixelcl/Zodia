/**
 * Configuración central de identidad y dominio de Zodia.
 * Al adquirir el dominio definitivo (ej. https://zodia.lat o https://somoszodia.cl),
 * basta actualizar SITE_ORIGIN / SUPPORT_EMAIL en este archivo y en variables de entorno.
 */
export const SITE_NAME = 'Zodia';
export const SITE_SLOGAN = 'Astrología • Numerología • Conexiones';
export const SITE_FULL_TITLE = `${SITE_NAME} — ${SITE_SLOGAN}`;
export const SITE_ORIGIN = process.env.NEXT_PUBLIC_SITE_ORIGIN || 'https://zodia.studiopixel.cl';
export const SITE_BASE_URL = `${SITE_ORIGIN}/zodia`;
export const SUPPORT_EMAIL = 'zodia@studiopixel.cl';
export const TERMS_VERSION = '2026-12-30-v2';
export const CREATOR_NAME = 'Studio Pixel';
