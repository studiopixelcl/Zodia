import type { ZeliosElement } from "./types";

export interface ElementalReactionResult {
  id:
    | "vaporizacion"
    | "magma"
    | "tormenta_ignea"
    | "escarcha"
    | "raices"
    | "tormenta_arena";
  name: string;
  bonusDamage: number;
  color: string;
  statusApplied?:
    | { kind: "burn" | "poison"; turns: number; dot: number }
    | { kind: "slow"; turns: number }
    | { kind: "def_break"; turns: number }
    | { kind: "overload"; turns: number };
  summary: string;
}

const PAIR_KEY = (a: ZeliosElement, b: ZeliosElement): string =>
  [a, b].sort().join("+");

export const ELEMENTAL_REACTIONS_GUIDE: Array<{
  elements: [ZeliosElement, ZeliosElement];
  name: string;
  bonusDamage: number;
  effectText: string;
  color: string;
}> = [
  {
    elements: ["Fuego", "Agua"],
    name: "Vaporización",
    bonusDamage: 12,
    effectText: "Sobrecarga (+25% daño recibido, 2t).",
    color: "#67e8f9",
  },
  {
    elements: ["Fuego", "Tierra"],
    name: "Magma",
    bonusDamage: 10,
    effectText: "Quemadura (6 HP/t, 2t).",
    color: "#fb923c",
  },
  {
    elements: ["Aire", "Fuego"],
    name: "Tormenta Ígnea",
    bonusDamage: 14,
    effectText: "Sobrecarga ígnea (2t).",
    color: "#facc15",
  },
  {
    elements: ["Agua", "Aire"],
    name: "Escarcha",
    bonusDamage: 8,
    effectText: "Ralentiza (-1 PM, 2t).",
    color: "#93c5fd",
  },
  {
    elements: ["Agua", "Tierra"],
    name: "Raíces",
    bonusDamage: 9,
    effectText: "Veneno astral (5 HP/t, 2t).",
    color: "#4ade80",
  },
  {
    elements: ["Aire", "Tierra"],
    name: "Tormenta de Arena",
    bonusDamage: 10,
    effectText: "Rompe defensa (-30% DEF, 2t).",
    color: "#fcd34d",
  },
];

const REACTION_MAP: Record<string, ElementalReactionResult> = {
  [PAIR_KEY("Fuego", "Agua")]: {
    id: "vaporizacion",
    name: "Vaporización",
    bonusDamage: 12,
    color: "#67e8f9",
    statusApplied: { kind: "overload", turns: 2 },
    summary: "Vaporización (+12 daño · Sobrecarga 2t)",
  },
  [PAIR_KEY("Fuego", "Tierra")]: {
    id: "magma",
    name: "Magma",
    bonusDamage: 10,
    color: "#fb923c",
    statusApplied: { kind: "burn", turns: 2, dot: 6 },
    summary: "Magma (+10 daño · Quemadura 2t)",
  },
  [PAIR_KEY("Aire", "Fuego")]: {
    id: "tormenta_ignea",
    name: "Tormenta Ígnea",
    bonusDamage: 14,
    color: "#facc15",
    statusApplied: { kind: "overload", turns: 2 },
    summary: "Tormenta Ígnea (+14 daño · Sobrecarga 2t)",
  },
  [PAIR_KEY("Agua", "Aire")]: {
    id: "escarcha",
    name: "Escarcha",
    bonusDamage: 8,
    color: "#93c5fd",
    statusApplied: { kind: "slow", turns: 2 },
    summary: "Escarcha (+8 daño · -1 PM 2t)",
  },
  [PAIR_KEY("Agua", "Tierra")]: {
    id: "raices",
    name: "Raíces",
    bonusDamage: 9,
    color: "#4ade80",
    statusApplied: { kind: "poison", turns: 2, dot: 5 },
    summary: "Raíces (+9 daño · Veneno 2t)",
  },
  [PAIR_KEY("Aire", "Tierra")]: {
    id: "tormenta_arena",
    name: "Tormenta de Arena",
    bonusDamage: 10,
    color: "#fcd34d",
    statusApplied: { kind: "def_break", turns: 2 },
    summary: "Tormenta de Arena (+10 daño · -30% DEF 2t)",
  },
};

export function resolveElementalReaction(
  prevElem: ZeliosElement | undefined,
  hitElem: ZeliosElement | undefined
): ElementalReactionResult | null {
  if (!prevElem || !hitElem || prevElem === hitElem) return null;
  return REACTION_MAP[PAIR_KEY(prevElem, hitElem)] || null;
}
