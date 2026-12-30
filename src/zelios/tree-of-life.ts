export type TreeBranch = "cuerpo" | "zodia" | "vinculo";

export interface TreeStatBonus {
  hp?: number;
  patk?: number;
  matk?: number;
  pdef?: number;
  mdef?: number;
  spd?: number;
  critRate?: number;
  maxPulso?: number;
  zodiaRegen?: number;
  tackle?: number;
  dodge?: number;
}

export interface TreeOfLifeNode {
  id: string;
  branch: TreeBranch;
  tier: 1 | 2 | 3 | 4;
  name: string;
  shortDesc: string;
  cost: number;
  requires?: string;
  bonus: TreeStatBonus;
}

export const TREE_BRANCH_META: Record<
  TreeBranch,
  { label: string; subtitle: string; accent: string; badgeClass: string }
> = {
  cuerpo: {
    label: "Cuerpo · Físico",
    subtitle: "Vitalidad, armadura y empuje cuerpo a cuerpo",
    accent: "text-rose-300",
    badgeClass: "border-rose-400/40 bg-rose-500/15 text-rose-200",
  },
  zodia: {
    label: "Zodia · Elemental",
    subtitle: "Energía Zodia, regeneración y daño elemental",
    accent: "text-cyan-300",
    badgeClass: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200",
  },
  vinculo: {
    label: "Vínculo · Táctica",
    subtitle: "Velocidad, críticos, huida y sinergia",
    accent: "text-amber-300",
    badgeClass: "border-amber-400/40 bg-amber-500/15 text-amber-200",
  },
};

export const TREE_OF_LIFE_NODES: TreeOfLifeNode[] = [
  // Rama Cuerpo · Físico
  {
    id: "cuerpo_1",
    branch: "cuerpo",
    tier: 1,
    name: "Raíz de Vitalidad",
    shortDesc: "+16 HP máx.",
    cost: 1,
    bonus: { hp: 16 },
  },
  {
    id: "cuerpo_2",
    branch: "cuerpo",
    tier: 2,
    name: "Temple de Hierro",
    shortDesc: "+5 ATQ Físico · +4 DEF Física",
    cost: 1,
    requires: "cuerpo_1",
    bonus: { patk: 5, pdef: 4 },
  },
  {
    id: "cuerpo_3",
    branch: "cuerpo",
    tier: 3,
    name: "Ancla de Tauro",
    shortDesc: "+10 Placaje · +6 DEF Física",
    cost: 2,
    requires: "cuerpo_2",
    bonus: { tackle: 10, pdef: 6 },
  },
  {
    id: "cuerpo_4",
    branch: "cuerpo",
    tier: 4,
    name: "Corazón de Titán",
    shortDesc: "+34 HP máx. · +8 ATQ Físico",
    cost: 2,
    requires: "cuerpo_3",
    bonus: { hp: 34, patk: 8 },
  },

  // Rama Zodia · Elemental
  {
    id: "zodia_1",
    branch: "zodia",
    tier: 1,
    name: "Chispa Interior",
    shortDesc: "+5 ATQ Elemental · +1 Zodia Máx.",
    cost: 1,
    bonus: { matk: 5, maxPulso: 1 },
  },
  {
    id: "zodia_2",
    branch: "zodia",
    tier: 2,
    name: "Flujo Constante",
    shortDesc: "+1 Regen. Zodia/turno",
    cost: 2,
    requires: "zodia_1",
    bonus: { zodiaRegen: 1 },
  },
  {
    id: "zodia_3",
    branch: "zodia",
    tier: 3,
    name: "Manto Astral",
    shortDesc: "+7 DEF Elemental · +6 ATQ Elemental",
    cost: 2,
    requires: "zodia_2",
    bonus: { mdef: 7, matk: 6 },
  },
  {
    id: "zodia_4",
    branch: "zodia",
    tier: 4,
    name: "Resonancia Suprema",
    shortDesc: "+1 Zodia Máx. · +1 Regen. Zodia/turno · +10 ATQ Elem.",
    cost: 3,
    requires: "zodia_3",
    bonus: { maxPulso: 1, zodiaRegen: 1, matk: 10 },
  },

  // Rama Vínculo · Táctica
  {
    id: "vinculo_1",
    branch: "vinculo",
    tier: 1,
    name: "Paso Ligero",
    shortDesc: "+4 Velocidad · +8 Huida",
    cost: 1,
    bonus: { spd: 4, dodge: 8 },
  },
  {
    id: "vinculo_2",
    branch: "vinculo",
    tier: 2,
    name: "Mirada Precisa",
    shortDesc: "+6% Prob. Crítico",
    cost: 1,
    requires: "vinculo_1",
    bonus: { critRate: 0.06 },
  },
  {
    id: "vinculo_3",
    branch: "vinculo",
    tier: 3,
    name: "Compás del Alba",
    shortDesc: "+6 Velocidad · +12 HP máx.",
    cost: 2,
    requires: "vinculo_2",
    bonus: { spd: 6, hp: 12 },
  },
  {
    id: "vinculo_4",
    branch: "vinculo",
    tier: 4,
    name: "Sintonía Total",
    shortDesc: "+8% Crítico · +10 Huida · +10 Placaje",
    cost: 2,
    requires: "vinculo_3",
    bonus: { critRate: 0.08, dodge: 10, tackle: 10 },
  },
];

export function getTreeNodeById(nodeId: string): TreeOfLifeNode | undefined {
  return TREE_OF_LIFE_NODES.find((n) => n.id === nodeId);
}

export function getTotalTreePoints(level: number, clearedChaptersCount: number): number {
  const safeLevel = Math.max(1, Math.floor(Number(level) || 1));
  const safeChapters = Math.max(0, Math.floor(Number(clearedChaptersCount) || 0));
  return safeLevel + safeChapters;
}

export function getSpentTreePoints(unlockedNodeIds: string[]): number {
  const unique = new Set(unlockedNodeIds);
  let total = 0;
  for (const id of unique) {
    const node = getTreeNodeById(id);
    if (node) total += node.cost;
  }
  return total;
}

export function getAvailableTreePoints(
  level: number,
  clearedChaptersCount: number,
  unlockedNodeIds: string[]
): number {
  return Math.max(
    0,
    getTotalTreePoints(level, clearedChaptersCount) - getSpentTreePoints(unlockedNodeIds)
  );
}

export function canUnlockTreeNode(
  nodeId: string,
  unlockedNodeIds: string[],
  availablePoints: number
): { ok: boolean; reason?: string } {
  const node = getTreeNodeById(nodeId);
  if (!node) return { ok: false, reason: "Nodo inexistente." };
  const set = new Set(unlockedNodeIds);
  if (set.has(nodeId)) return { ok: false, reason: "Ya desbloqueado." };
  if (node.requires && !set.has(node.requires)) {
    const req = getTreeNodeById(node.requires);
    return { ok: false, reason: `Requiere «${req?.name || node.requires}».` };
  }
  if (availablePoints < node.cost) {
    return { ok: false, reason: `Necesitas ${node.cost} pt(s) del Árbol.` };
  }
  return { ok: true };
}

export function computeTreeBonuses(unlockedNodeIds: unknown): Required<TreeStatBonus> {
  const totals: Required<TreeStatBonus> = {
    hp: 0,
    patk: 0,
    matk: 0,
    pdef: 0,
    mdef: 0,
    spd: 0,
    critRate: 0,
    maxPulso: 0,
    zodiaRegen: 0,
    tackle: 0,
    dodge: 0,
  };
  if (!Array.isArray(unlockedNodeIds)) return totals;
  const unique = new Set(unlockedNodeIds.map(String));
  for (const id of unique) {
    const node = getTreeNodeById(id);
    if (!node) continue;
    totals.hp += node.bonus.hp || 0;
    totals.patk += node.bonus.patk || 0;
    totals.matk += node.bonus.matk || 0;
    totals.pdef += node.bonus.pdef || 0;
    totals.mdef += node.bonus.mdef || 0;
    totals.spd += node.bonus.spd || 0;
    totals.critRate += node.bonus.critRate || 0;
    totals.maxPulso += node.bonus.maxPulso || 0;
    totals.zodiaRegen += node.bonus.zodiaRegen || 0;
    totals.tackle += node.bonus.tackle || 0;
    totals.dodge += node.bonus.dodge || 0;
  }
  return totals;
}
