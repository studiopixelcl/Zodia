import type { ZeliosElement } from "./types";

export type PetEggStage = "locked" | "egg" | "hatchling" | "companion";

export interface ZeliosPetEggState {
  element: ZeliosElement;
  name: string;
  feeds: number;
  lastFeedDate?: string | null;
}

export const PET_FEED_COST_POLVO = 35;
export const PET_UNLOCK_MIN_LEVEL = 2;
export const PET_UNLOCK_MIN_CHAPTERS = 1;

export function isPetIncubatorUnlocked(level: number, clearedChaptersCount: number): boolean {
  return level >= PET_UNLOCK_MIN_LEVEL || clearedChaptersCount >= PET_UNLOCK_MIN_CHAPTERS;
}

export function getPetEggStage(
  egg: ZeliosPetEggState | null | undefined,
  unlocked: boolean
): PetEggStage {
  if (!unlocked) return "locked";
  if (!egg || egg.feeds < 3) return "egg";
  if (egg.feeds < 6) return "hatchling";
  return "companion";
}

export function getPetEggBonus(
  egg: ZeliosPetEggState | null | undefined,
  unlocked: boolean
): { hp: number; matk: number; spd: number; label: string } {
  const stage = getPetEggStage(egg, unlocked);
  if (stage === "locked" || stage === "egg") {
    return { hp: 0, matk: 0, spd: 0, label: "Sin bonificación activa (incubando)." };
  }
  if (stage === "hatchling") {
    return { hp: 10, matk: 4, spd: 2, label: "Cría activa: +10 HP · +4 ATQ Elem. · +2 VEL" };
  }
  return { hp: 22, matk: 9, spd: 5, label: "Compañero fiel: +22 HP · +9 ATQ Elem. · +5 VEL" };
}

export interface ZeliosSetBonusDef {
  id: string;
  name: string;
  element: ZeliosElement;
  keywords: string[];
  twoPiece: string;
  threePiece: string;
}

export const ZELIOS_EQUIPMENT_SETS: ZeliosSetBonusDef[] = [
  {
    id: "set_solar",
    name: "Set Corona Solar",
    element: "Fuego",
    keywords: ["solar", "fuego", "sol", "llama", "brasa", "fénix"],
    twoPiece: "+12% Daño Físico y Elemental",
    threePiece: "+1 Zodia Máx. al iniciar combate",
  },
  {
    id: "set_telurico",
    name: "Set Bastión Telúrico",
    element: "Tierra",
    keywords: ["tierra", "jade", "roca", "titán", "telúric", "bastión"],
    twoPiece: "+10% DEF Física y Elemental",
    threePiece: "+18 Escudo inicial por batalla",
  },
  {
    id: "set_eter",
    name: "Set Pluma de Éter",
    element: "Aire",
    keywords: ["aire", "éter", "viento", "brisa", "sideral", "tormenta"],
    twoPiece: "+6 Velocidad y +8 Huida",
    threePiece: "+1 PM en el primer turno",
  },
  {
    id: "set_abisal",
    name: "Set Marea Abisal",
    element: "Agua",
    keywords: ["agua", "abisal", "marea", "perla", "océano", "luna"],
    twoPiece: "+15% Curación y Escudos",
    threePiece: "Limpia 1 estado alterado al usar Zodia",
  },
];

export function evaluateEquippedSets(
  equipped: Record<string, Record<string, unknown> | null> | undefined
): Array<{ set: ZeliosSetBonusDef; matchedPieces: number }> {
  const names = Object.values(equipped || {})
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .map((item) => String(item.name || "").toLowerCase());

  return ZELIOS_EQUIPMENT_SETS.map((set) => {
    const matchedPieces = names.filter((n) =>
      set.keywords.some((kw) => n.includes(kw))
    ).length;
    return { set, matchedPieces };
  }).filter((entry) => entry.matchedPieces > 0);
}

export interface ZeliosGatheringMission {
  id: string;
  material: string;
  element: ZeliosElement;
  description: string;
  polvoReward: number;
  expReward: number;
  recommendedSet: string;
}

export const ZELIOS_GATHERING_MISSIONS: ZeliosGatheringMission[] = [
  {
    id: "gather_rubi",
    material: "Rubí Solar",
    element: "Fuego",
    description: "Recolecta fragmentos ígneos para forjar piezas del Set Corona Solar.",
    polvoReward: 45,
    expReward: 20,
    recommendedSet: "Set Corona Solar",
  },
  {
    id: "gather_jade",
    material: "Jade Telúrico",
    element: "Tierra",
    description: "Extrae cristal denso de las ruinas para reforzar armaduras y escudos.",
    polvoReward: 45,
    expReward: 20,
    recommendedSet: "Set Bastión Telúrico",
  },
  {
    id: "gather_pluma",
    material: "Pluma de Éter",
    element: "Aire",
    description: "Reúne hebras de viento puro para mejoras de velocidad y alcance.",
    polvoReward: 45,
    expReward: 20,
    recommendedSet: "Set Pluma de Éter",
  },
  {
    id: "gather_perla",
    material: "Perla Abisal",
    element: "Agua",
    description: "Cosecha energía lunar para elixires y piezas del Set Marea Abisal.",
    polvoReward: 45,
    expReward: 20,
    recommendedSet: "Set Marea Abisal",
  },
];
