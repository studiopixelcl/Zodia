import type { SignId } from "@/src/types/game";

export type CharacterAnimState = "idle" | "cast" | "hit";

export interface SpriteAnimationClip {
  /** Fila del spritesheet (0-indexed). */
  row: number;
  /** Cantidad de frames en el ciclo. */
  frames: number;
  /** Velocidad de reproducción en cuadros por segundo. */
  fps: number;
  /** Si el ciclo se repite o se mantiene en el último frame. */
  loop: boolean;
}

export interface CharacterAssetConfig {
  sign: SignId;
  /**
   * Mantener en `false` mientras los archivos PNG no estén colocados en `public/assets/`.
   * Evita errores 404 en la consola del navegador y activa el fallback astral limpio.
   * Cuando agregues los PNG, cambia `enabled: true`.
   */
  enabled: boolean;
  /** Ruta pública del spritesheet horizontal por signo (ej. `/zodia/assets/characters/leo-sheet.png`). */
  spriteSheet: string;
  frameWidth: number;
  frameHeight: number;
  /** Pivot normalizado (0..1) usado para apoyar al personaje en la casilla isométrica. */
  pivot: { x: number; y: number };
  /** Escala relativa respecto a `tileW` del tablero. */
  isoScale: number;
  /** Ajuste fino normalizado en proporción de `tileW` / `tileH`. */
  offset: { x: number; y: number };
  animations: Record<CharacterAnimState, SpriteAnimationClip>;
  /** Ruta pública del retrato de turno activo (ej. `/zodia/assets/portraits/leo-portrait.png`). */
  portrait: string;
  portraitFallback: {
    ring: string;
    glow: string;
    gradientFrom: string;
    gradientTo: string;
    constellationDots: ReadonlyArray<{ x: number; y: number; r: number }>;
  };
}

export const CHARACTER_ASSETS: Record<SignId, CharacterAssetConfig> = {
  leo: {
    sign: "leo",
    enabled: false,
    spriteSheet: "/zodia/assets/characters/leo-sheet.png",
    frameWidth: 128,
    frameHeight: 128,
    pivot: { x: 0.5, y: 0.88 },
    isoScale: 1.06,
    offset: { x: 0, y: 0.05 },
    animations: {
      idle: { row: 0, frames: 4, fps: 6, loop: true },
      cast: { row: 1, frames: 4, fps: 10, loop: false },
      hit: { row: 2, frames: 2, fps: 10, loop: false },
    },
    portrait: "/zodia/assets/portraits/leo-portrait.png",
    portraitFallback: {
      ring: "#f97316",
      glow: "rgba(249, 115, 22, 0.34)",
      gradientFrom: "#2d160c",
      gradientTo: "#090c14",
      constellationDots: [
        { x: 24, y: 24, r: 1.6 },
        { x: 40, y: 18, r: 2 },
        { x: 52, y: 34, r: 1.4 },
        { x: 30, y: 48, r: 1.8 },
      ],
    },
  },
  capricornio: {
    sign: "capricornio",
    enabled: false,
    spriteSheet: "/zodia/assets/characters/capricornio-sheet.png",
    frameWidth: 128,
    frameHeight: 128,
    pivot: { x: 0.5, y: 0.9 },
    isoScale: 1.12,
    offset: { x: 0, y: 0.04 },
    animations: {
      idle: { row: 0, frames: 4, fps: 5, loop: true },
      cast: { row: 1, frames: 4, fps: 9, loop: false },
      hit: { row: 2, frames: 2, fps: 10, loop: false },
    },
    portrait: "/zodia/assets/portraits/capricornio-portrait.png",
    portraitFallback: {
      ring: "#10b981",
      glow: "rgba(16, 185, 129, 0.3)",
      gradientFrom: "#0a221c",
      gradientTo: "#090c14",
      constellationDots: [
        { x: 18, y: 28, r: 1.8 },
        { x: 34, y: 20, r: 1.5 },
        { x: 50, y: 28, r: 2 },
        { x: 40, y: 48, r: 1.5 },
      ],
    },
  },
  geminis: {
    sign: "geminis",
    enabled: false,
    spriteSheet: "/zodia/assets/characters/geminis-sheet.png",
    frameWidth: 128,
    frameHeight: 128,
    pivot: { x: 0.5, y: 0.86 },
    isoScale: 1.0,
    offset: { x: 0, y: 0.02 },
    animations: {
      idle: { row: 0, frames: 4, fps: 7, loop: true },
      cast: { row: 1, frames: 4, fps: 12, loop: false },
      hit: { row: 2, frames: 2, fps: 12, loop: false },
    },
    portrait: "/zodia/assets/portraits/geminis-portrait.png",
    portraitFallback: {
      ring: "#a78bfa",
      glow: "rgba(167, 139, 250, 0.34)",
      gradientFrom: "#191532",
      gradientTo: "#090c14",
      constellationDots: [
        { x: 22, y: 18, r: 2 },
        { x: 44, y: 18, r: 2 },
        { x: 24, y: 46, r: 1.4 },
        { x: 42, y: 46, r: 1.4 },
      ],
    },
  },
  piscis: {
    sign: "piscis",
    enabled: false,
    spriteSheet: "/zodia/assets/characters/piscis-sheet.png",
    frameWidth: 128,
    frameHeight: 128,
    pivot: { x: 0.5, y: 0.87 },
    isoScale: 1.02,
    offset: { x: 0, y: 0.03 },
    animations: {
      idle: { row: 0, frames: 4, fps: 6, loop: true },
      cast: { row: 1, frames: 4, fps: 10, loop: false },
      hit: { row: 2, frames: 2, fps: 10, loop: false },
    },
    portrait: "/zodia/assets/portraits/piscis-portrait.png",
    portraitFallback: {
      ring: "#2dd4bf",
      glow: "rgba(45, 212, 191, 0.32)",
      gradientFrom: "#0c2329",
      gradientTo: "#090c14",
      constellationDots: [
        { x: 20, y: 22, r: 1.6 },
        { x: 34, y: 36, r: 1.9 },
        { x: 48, y: 24, r: 1.6 },
        { x: 46, y: 48, r: 1.4 },
      ],
    },
  },
};

export interface SpriteFrameRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  frameIndex: number;
  row: number;
}

/**
 * Calcula de forma pura y determinista el recorte del frame actual dentro del spritesheet.
 */
export function resolveSpriteFrame(
  config: CharacterAssetConfig,
  animState: CharacterAnimState,
  elapsedMs: number
): SpriteFrameRect {
  const clip = config.animations[animState] ?? config.animations.idle;
  const safeElapsed = Math.max(0, elapsedMs);
  const rawFrame = Math.floor((safeElapsed / 1000) * clip.fps);
  const frameIndex = clip.loop
    ? rawFrame % Math.max(1, clip.frames)
    : Math.min(Math.max(0, clip.frames - 1), rawFrame);

  return {
    sx: frameIndex * config.frameWidth,
    sy: clip.row * config.frameHeight,
    sw: config.frameWidth,
    sh: config.frameHeight,
    frameIndex,
    row: clip.row,
  };
}

export interface SpriteLoadEntry {
  status: "idle" | "loading" | "ready" | "error";
  image: HTMLImageElement | null;
}

/**
 * Cache cliente para spritesheets. Solo intenta cargar la imagen si `config.enabled === true`,
 * garantizando 0 errores 404 en consola cuando los PNG aún no existen.
 */
export function createSpriteSheetCache(): {
  getImage(sign: SignId): HTMLImageElement | null;
  preloadEnabled(): void;
  dispose(): void;
} {
  const entries: Partial<Record<SignId, SpriteLoadEntry>> = {};
  let disposed = false;

  const ensureLoaded = (sign: SignId): HTMLImageElement | null => {
    const config = CHARACTER_ASSETS[sign];
    if (!config.enabled || typeof Image === "undefined") {
      return null;
    }

    const existing = entries[sign];
    if (existing) {
      return existing.status === "ready" ? existing.image : null;
    }

    const entry: SpriteLoadEntry = { status: "loading", image: null };
    entries[sign] = entry;

    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (disposed) return;
      entry.status = "ready";
      entry.image = img;
    };
    img.onerror = () => {
      if (disposed) return;
      entry.status = "error";
      entry.image = null;
    };
    img.src = config.spriteSheet;
    return null;
  };

  return {
    getImage: ensureLoaded,
    preloadEnabled: () => {
      (Object.keys(CHARACTER_ASSETS) as SignId[]).forEach((sign) => {
        if (CHARACTER_ASSETS[sign].enabled) {
          ensureLoaded(sign);
        }
      });
    },
    dispose: () => {
      disposed = true;
    },
  };
}
