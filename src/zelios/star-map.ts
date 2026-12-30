import type { ZeliosElement } from "./types";
import { ZELIOS_CHAPTERS } from "./chapters";

export interface StarMapHouse {
  number: number;
  sign: string;
  glyph: string;
  title: string;
  location: string;
  element: ZeliosElement;
  recommendedLevel: number;
  lore: string;
  /** ID del capítulo jugable vinculado (Casas 1–5 activas hoy; 6–12 próximas expansiones). */
  chapterId: string | null;
  requiredClearedHouses: number;
}

export const ZELIOS_STAR_MAP: StarMapHouse[] = [
  {
    number: 1,
    sign: "Aries",
    glyph: "♈",
    title: "El Bosque Arcaico",
    location: "Casa I · Ruinas del Pedestal",
    element: "Fuego",
    recommendedLevel: 1,
    lore: "Tu energía Zodia despierta junto a Dax mientras criaturas cristalizadas rodean la brújula.",
    chapterId: ZELIOS_CHAPTERS[0]?.id || "cap_bosque",
    requiredClearedHouses: 0,
  },
  {
    number: 2,
    sign: "Tauro",
    glyph: "♉",
    title: "Salón del Gran Portal",
    location: "Casa II · Bastión Imperial",
    element: "Tierra",
    recommendedLevel: 2,
    lore: "La Reina Kormin aguarda frente al portal para impedir que cruces el umbral.",
    chapterId: ZELIOS_CHAPTERS[1]?.id || "cap_portal",
    requiredClearedHouses: 1,
  },
  {
    number: 3,
    sign: "Géminis",
    glyph: "♊",
    title: ZELIOS_CHAPTERS[2]?.title || "Sendero de Eco",
    location: `Casa III · ${ZELIOS_CHAPTERS[2]?.location || "Valle del Eco"}`,
    element: "Aire",
    recommendedLevel: ZELIOS_CHAPTERS[2]?.recommendedLevel || 3,
    lore: ZELIOS_CHAPTERS[2]?.excerpt || "Los reflejos de Zodia se duplican y exigen dominar la línea de visión.",
    chapterId: ZELIOS_CHAPTERS[2]?.id || null,
    requiredClearedHouses: 2,
  },
  {
    number: 4,
    sign: "Cáncer",
    glyph: "♋",
    title: ZELIOS_CHAPTERS[3]?.title || "Refugio de la Marea",
    location: `Casa IV · ${ZELIOS_CHAPTERS[3]?.location || "Costa Astral"}`,
    element: "Agua",
    recommendedLevel: ZELIOS_CHAPTERS[3]?.recommendedLevel || 4,
    lore: ZELIOS_CHAPTERS[3]?.excerpt || "Corrientes lunares alteran la cadencia de tu energía Zodia.",
    chapterId: ZELIOS_CHAPTERS[3]?.id || null,
    requiredClearedHouses: 3,
  },
  {
    number: 5,
    sign: "Leo",
    glyph: "♌",
    title: ZELIOS_CHAPTERS[4]?.title || "Operación Espejismo",
    location: `Casa V · ${ZELIOS_CHAPTERS[4]?.location || "Cámara Solar"}`,
    element: "Fuego",
    recommendedLevel: ZELIOS_CHAPTERS[4]?.recommendedLevel || 5,
    lore: ZELIOS_CHAPTERS[4]?.excerpt || "La corona del Imperio arde sobre el tablero final de la temporada 1.",
    chapterId: ZELIOS_CHAPTERS[4]?.id || null,
    requiredClearedHouses: 4,
  },
  {
    number: 6,
    sign: "Virgo",
    glyph: "♍",
    title: "Observatorio de Plata",
    location: "Casa VI · Próximamente",
    element: "Tierra",
    recommendedLevel: 6,
    lore: "Precisión absoluta, glifos en el suelo y pruebas de estrategia pura.",
    chapterId: null,
    requiredClearedHouses: 5,
  },
  {
    number: 7,
    sign: "Libra",
    glyph: "♎",
    title: "Puente del Equilibrio",
    location: "Casa VII · Próximamente",
    element: "Aire",
    recommendedLevel: 7,
    lore: "Cada ventaja elemental tiene un costo en el tablero suspendido.",
    chapterId: null,
    requiredClearedHouses: 5,
  },
  {
    number: 8,
    sign: "Escorpio",
    glyph: "♏",
    title: "Fosa Abisal",
    location: "Casa VIII · Próximamente",
    element: "Agua",
    recommendedLevel: 8,
    lore: "Sombras, invisibilidad táctica y venenos de Zodia corrupto.",
    chapterId: null,
    requiredClearedHouses: 5,
  },
  {
    number: 9,
    sign: "Sagitario",
    glyph: "♐",
    title: "Muralla del Horizonte",
    location: "Casa IX · Próximamente",
    element: "Fuego",
    recommendedLevel: 9,
    lore: "Combate de largo alcance sobre ruinas abiertas.",
    chapterId: null,
    requiredClearedHouses: 5,
  },
  {
    number: 10,
    sign: "Capricornio",
    glyph: "♑",
    title: "Cumbre de Obsidiana",
    location: "Casa X · Próximamente",
    element: "Tierra",
    recommendedLevel: 10,
    lore: "Guardianes inamovibles protegen las reliquias ancestrales.",
    chapterId: null,
    requiredClearedHouses: 5,
  },
  {
    number: 11,
    sign: "Acuario",
    glyph: "♒",
    title: "Archivo de Éter",
    location: "Casa XI · Próximamente",
    element: "Aire",
    recommendedLevel: 11,
    lore: "Tormentas de energía Zodia multiplican las reacciones elementales.",
    chapterId: null,
    requiredClearedHouses: 5,
  },
  {
    number: 12,
    sign: "Piscis",
    glyph: "♓",
    title: "Trono de las Estrellas",
    location: "Casa XII · Próximamente",
    element: "Agua",
    recommendedLevel: 12,
    lore: "El origen de Zodia y el encuentro final contra el Eclipse.",
    chapterId: null,
    requiredClearedHouses: 5,
  },
];

/**
 * Desbloqueo progresivo de ranuras de hechizo según nivel del héroe:
 * - Nivel 1–2: 2 ranuras iniciales
 * - Nivel 3–4: 3 ranuras
 * - Nivel 5+:  4 ranuras completas
 */
export function getUnlockedSpellSlots(level = 1): number {
  const safeLv = Math.max(1, Number(level) || 1);
  if (safeLv >= 5) return 4;
  if (safeLv >= 3) return 3;
  return 2;
}

/**
 * Elimina el término genérico "mágico": todo daño en Zelios es Físico o Elemental.
 */
export function formatDamageCategory(
  damageType?: "physical" | "magical" | "elemental"
): "Físico" | "Elemental" {
  return damageType === "physical" ? "Físico" : "Elemental";
}

/**
 * Matriz formal de ventajas y resistencias elementales de Zelios:
 * Fuego > Tierra > Aire > Agua > Fuego
 */
export function getElementalMatchup(
  attacker: ZeliosElement,
  defender: ZeliosElement
): { label: "Ventaja" | "Resistencia" | "Neutro"; multiplier: number } {
  if (attacker === defender) return { label: "Neutro", multiplier: 1 };
  const beats: Record<ZeliosElement, ZeliosElement> = {
    Fuego: "Tierra",
    Tierra: "Aire",
    Aire: "Agua",
    Agua: "Fuego",
  };
  if (beats[attacker] === defender) return { label: "Ventaja", multiplier: 1.25 };
  if (beats[defender] === attacker) return { label: "Resistencia", multiplier: 0.85 };
  return { label: "Neutro", multiplier: 1 };
}
