import { getZodiacSymbol } from './astrology';

const ELEMENT_PALETTES = {
  Fuego: {
    bgStart: '#14070c',
    bgMid: '#3b0d19',
    bgEnd: '#08060d',
    glow: '#f59e0b',
    accent: '#fb7185',
    ring: '#fbbf24',
  },
  Tierra: {
    bgStart: '#061310',
    bgMid: '#0b2e25',
    bgEnd: '#06090d',
    glow: '#10b981',
    accent: '#34d399',
    ring: '#fbbf24',
  },
  Aire: {
    bgStart: '#060d1c',
    bgMid: '#0c2d4d',
    bgEnd: '#060812',
    glow: '#06b6d4',
    accent: '#38bdf8',
    ring: '#a78bfa',
  },
  Agua: {
    bgStart: '#07081c',
    bgMid: '#1e1b4b',
    bgEnd: '#060611',
    glow: '#6366f1',
    accent: '#818cf8',
    ring: '#e879f9',
  },
  Éter: {
    bgStart: '#090718',
    bgMid: '#261247',
    bgEnd: '#06070f',
    glow: '#06b6d4',
    accent: '#c084fc',
    ring: '#f472b6',
  },
};

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getInitials(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return '✦';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Detecta si una URL corresponde a un placeholder externo (Unsplash, ui-avatars o vacía)
 */
export function isPlaceholderImageUrl(url) {
  if (!url || typeof url !== 'string') return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.includes('unsplash.com')) return true;
  if (trimmed.includes('ui-avatars.com')) return true;
  return false;
}

/**
 * Genera un SVG Data URI cósmico nativo (sin dependencias externas ni red)
 * basado en el signo, elemento e iniciales del usuario.
 */
export function getAstralAvatarDataUri({
  name = 'Sintonizador',
  sign = 'Cosmos',
  element = 'Éter',
  variant = 'avatar', // 'avatar' (1:1) | 'card' (4:5 vertical para tarjetas de citas)
} = {}) {
  const palette = ELEMENT_PALETTES[element] || ELEMENT_PALETTES.Éter;
  const symbol = getZodiacSymbol(sign) || '✦';
  const initials = escapeXml(getInitials(name));
  const safeSign = escapeXml(sign || 'Cosmos');
  const safeElement = escapeXml(element || 'Éter');

  if (variant === 'card') {
    const svgCard = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${palette.bgStart}"/>
          <stop offset="50%" stop-color="${palette.bgMid}"/>
          <stop offset="100%" stop-color="${palette.bgEnd}"/>
        </linearGradient>
        <radialGradient id="nebula" cx="50%" cy="38%" r="48%">
          <stop offset="0%" stop-color="${palette.glow}" stop-opacity="0.32"/>
          <stop offset="55%" stop-color="${palette.accent}" stop-opacity="0.12"/>
          <stop offset="100%" stop-color="${palette.bgEnd}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="800" height="1000" fill="url(#bg)"/>
      <rect width="800" height="1000" fill="url(#nebula)"/>
      <g fill="#ffffff" opacity="0.35">
        <circle cx="130" cy="150" r="2"/><circle cx="670" cy="190" r="2.5"/><circle cx="220" cy="290" r="1.5"/>
        <circle cx="610" cy="340" r="1.8"/><circle cx="150" cy="540" r="2"/><circle cx="660" cy="580" r="2.2"/>
        <circle cx="400" cy="110" r="2.5"/><circle cx="310" cy="670" r="1.5"/><circle cx="520" cy="690" r="1.8"/>
      </g>
      <g transform="translate(400, 380)">
        <circle r="190" fill="none" stroke="${palette.accent}" stroke-opacity="0.18" stroke-width="1.5" stroke-dasharray="6 8"/>
        <circle r="148" fill="none" stroke="${palette.ring}" stroke-opacity="0.32" stroke-width="1.5"/>
        <circle r="110" fill="${palette.bgStart}" fill-opacity="0.65" stroke="${palette.glow}" stroke-opacity="0.6" stroke-width="2.5"/>
        <text y="12" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI Symbol, Apple Symbols, sans-serif" font-size="92" fill="#ffffff">${escapeXml(symbol)}</text>
      </g>
      <text x="400" y="625" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="700" letter-spacing="6" fill="${palette.accent}" opacity="0.9">${safeSign.toUpperCase()} • ${safeElement.toUpperCase()}</text>
      <text x="400" y="662" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="16" letter-spacing="3" fill="#94a3b8" opacity="0.8">ESENCIA ASTRAL • ${initials}</text>
    </svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svgCard)}`;
  }

  const svgAvatar = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${palette.bgStart}"/>
        <stop offset="55%" stop-color="${palette.bgMid}"/>
        <stop offset="100%" stop-color="${palette.bgEnd}"/>
      </linearGradient>
      <radialGradient id="aura" cx="50%" cy="45%" r="55%">
        <stop offset="0%" stop-color="${palette.glow}" stop-opacity="0.38"/>
        <stop offset="100%" stop-color="${palette.bgEnd}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="400" height="400" fill="url(#bg)"/>
    <rect width="400" height="400" fill="url(#aura)"/>
    <circle cx="200" cy="200" r="158" fill="none" stroke="${palette.accent}" stroke-opacity="0.25" stroke-width="2" stroke-dasharray="5 7"/>
    <circle cx="200" cy="200" r="126" fill="${palette.bgStart}" fill-opacity="0.55" stroke="${palette.glow}" stroke-opacity="0.55" stroke-width="2.5"/>
    <text x="200" y="186" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI Symbol, Apple Symbols, sans-serif" font-size="96" fill="#ffffff">${escapeXml(symbol)}</text>
    <text x="200" y="272" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="700" letter-spacing="4" fill="${palette.accent}">${initials}</text>
  </svg>`;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svgAvatar)}`;
}

/**
 * Extrae las fotos reales subidas por el usuario, descartando placeholders antiguos.
 */
export function extractRealPhotos(photosInput, primaryImage = null) {
  let rawList = [];
  if (Array.isArray(photosInput)) {
    rawList = photosInput;
  } else if (typeof photosInput === 'string' && photosInput.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(photosInput);
      if (Array.isArray(parsed)) rawList = parsed;
    } catch {}
  } else if (typeof photosInput === 'string' && photosInput.trim()) {
    rawList = [photosInput.trim()];
  }

  const clean = rawList.filter(url => typeof url === 'string' && !isPlaceholderImageUrl(url));
  if (clean.length === 0 && primaryImage && !isPlaceholderImageUrl(primaryImage)) {
    clean.push(primaryImage);
  }
  return clean;
}

/**
 * Resuelve la mejor imagen disponible para un usuario o candidato:
 * primero su foto real subida (o de Google OAuth), y si no tiene, su avatar astral nativo.
 */
export function resolveAstralImage(entity = {}, variant = 'avatar') {
  if (!entity) {
    return getAstralAvatarDataUri({ variant });
  }
  const realPhotos = extractRealPhotos(
    entity.photos,
    entity.user_image || entity.avatar_url || entity.authorImage || entity.author_image || entity.image
  );
  if (realPhotos.length > 0) {
    return realPhotos[0];
  }
  return getAstralAvatarDataUri({
    name: entity.user_name || entity.nombre_actual || entity.authorName || entity.author_name || entity.fullName || entity.name || 'Sintonizador',
    sign: entity.sign || entity.authorSign || entity.author_sign || 'Cosmos',
    element: entity.element || entity.authorElement || entity.author_element || 'Éter',
    variant,
  });
}
