import { ZELIOS_EXTRA_SKILLS } from "./arsenal";
import type { ZeliosElement, ZeliosSkill, ZeliosUnit } from "./types";
import { getItemEffectiveStats } from "@/src/components/astral/rpg/rpg-engine";

export interface ZeliosCompanionTemplate {
  id: string;
  name: string;
  title: string;
  sign: string;
  glyph: string;
  avatarUrl?: string;
  element: ZeliosElement;
  rarity: "raro" | "epico" | "legendario";
  accent: string;
  baseHp: number;
  basePatk: number;
  baseMatk: number;
  basePdef: number;
  baseMdef: number;
  baseSpd: number;
  baseCrit: number;
  range: number;
  weaponLabel: string;
  lore: string;
  skills: [ZeliosSkill, ZeliosSkill];
}

export const ZELIOS_COMPANIONS: ZeliosCompanionTemplate[] = [
  {
    id: "comp_dax",
    name: "Dax",
    title: "Arquitecto de Zodia",
    sign: "Acuario",
    glyph: "⚙",
    avatarUrl: "/zodia/assets/zelios/dax.jpg",
    element: "Aire",
    rarity: "epico",
    accent: "#38bdf8",
    baseHp: 94,
    basePatk: 16,
    baseMatk: 21,
    basePdef: 11,
    baseMdef: 12,
    baseSpd: 38,
    baseCrit: 0.18,
    range: 2,
    weaponLabel: "Guantes de Arquitecto",
    lore: "Tu inseparable ingeniero aliado. Despliega barreras de Zodia y discos electromagnéticos.",
    skills: [
      {
        id: "dax_discos",
        name: "Discos Magnéticos",
        shortLabel: "Discos EM",
        description: "Ralentiza al enemigo (-1 PM), marca Sobrecarga (+25% daño) y hace daño mágico.",
        pulsoCost: 2,
        minRange: 1,
        maxRange: 4,
        cooldown: 1,
        multiplier: 1.2,
        damageType: "magical",
        targetKind: "enemy",
        aoeShape: "cross",
        effect: { type: "slow_atk", turns: 2 },
      },
      {
        id: "dax_barrera",
        name: "Barrera de Zodia",
        shortLabel: "Barrera",
        description: "Despliega un escudo (+22) y restaura +12 HP ignorando LdV.",
        pulsoCost: 2,
        minRange: 0,
        maxRange: 4,
        cooldown: 2,
        multiplier: 1.0,
        damageType: "magical",
        targetKind: "ally",
        aoeShape: "single",
        requiresLoS: false,
        effect: { type: "shield_heal", shield: 22, heal: 12 },
      },
    ],
  },
  {
    id: "comp_lyra",
    name: "Lyra",
    title: "Oráculo de las Mareas",
    sign: "Piscis",
    glyph: "◈",
    element: "Agua",
    rarity: "raro",
    accent: "#60a5fa",
    baseHp: 88,
    basePatk: 12,
    baseMatk: 20,
    basePdef: 9,
    baseMdef: 14,
    baseSpd: 34,
    baseCrit: 0.14,
    range: 3,
    weaponLabel: "Orbe de Marea",
    lore: "Canaliza el agua lunar para sanar aliados detrás de muros y desgastar jefes de Fuego.",
    skills: [
      ZELIOS_EXTRA_SKILLS.marea_curativa,
      {
        id: "lyra_pulso_agua",
        name: "Torrente Astral",
        shortLabel: "Torrente",
        description: "Proyectil acuático preciso con Sobrecarga.",
        pulsoCost: 2,
        minRange: 1,
        maxRange: 4,
        cooldown: 1,
        multiplier: 1.25,
        damageType: "magical",
        targetKind: "enemy",
        aoeShape: "single",
        effect: { type: "overcharge", turns: 2 },
      },
    ],
  },
  {
    id: "comp_kael",
    name: "Kael",
    title: "Guardia de Oakhaven",
    sign: "Tauro",
    glyph: "⛨",
    element: "Tierra",
    rarity: "raro",
    accent: "#34d399",
    baseHp: 118,
    basePatk: 22,
    baseMatk: 10,
    basePdef: 16,
    baseMdef: 11,
    baseSpd: 26,
    baseCrit: 0.12,
    range: 2,
    weaponLabel: "Mandoble de Oakhaven",
    lore: "Muro inquebrantable experto en placar enemigos cuerpo a cuerpo y romper armaduras.",
    skills: [
      ZELIOS_EXTRA_SKILLS.seismo_granito,
      {
        id: "kael_baluarte",
        name: "Baluarte Telúrico",
        shortLabel: "Baluarte",
        description: "Escudo pesado personal (+28) para resistir la línea frontal.",
        pulsoCost: 2,
        minRange: 0,
        maxRange: 1,
        cooldown: 2,
        multiplier: 1.0,
        damageType: "physical",
        targetKind: "ally",
        aoeShape: "single",
        requiresLoS: false,
        effect: { type: "shield", shield: 28 },
      },
    ],
  },
  {
    id: "comp_vex",
    name: "Vex",
    title: "Sombra del Convoy",
    sign: "Géminis",
    glyph: "✦",
    element: "Aire",
    rarity: "epico",
    accent: "#22d3ee",
    baseHp: 86,
    basePatk: 25,
    baseMatk: 14,
    basePdef: 9,
    baseMdef: 9,
    baseSpd: 46,
    baseCrit: 0.28,
    range: 2,
    weaponLabel: "Dagas del Convoy",
    lore: "Infiltrador veloz que abre el combate primero, esquiva golpes y encadena críticos.",
    skills: [
      ZELIOS_EXTRA_SKILLS.corte_espejismo,
      {
        id: "vex_empuje",
        name: "Patada Ciclónica",
        shortLabel: "Ciclón",
        description: "Empuja al objetivo contra obstáculos causando daño de colisión.",
        pulsoCost: 1,
        minRange: 1,
        maxRange: 2,
        cooldown: 1,
        multiplier: 1.15,
        damageType: "physical",
        targetKind: "enemy",
        aoeShape: "single",
        effect: { type: "push" },
      },
    ],
  },
  {
    id: "comp_aurelia",
    name: "Aurelia",
    title: "Soberana Solar",
    sign: "Leo",
    glyph: "☀",
    element: "Fuego",
    rarity: "legendario",
    accent: "#fb923c",
    baseHp: 108,
    basePatk: 26,
    baseMatk: 28,
    basePdef: 13,
    baseMdef: 13,
    baseSpd: 42,
    baseCrit: 0.26,
    range: 3,
    weaponLabel: "Espada Solar",
    lore: "Campeona legendaria capaz de incinerar zonas completas ignorando coberturas.",
    skills: [
      ZELIOS_EXTRA_SKILLS.llamarada_solar,
      {
        id: "aurelia_rugido",
        name: "Corona de Fuego",
        shortLabel: "Corona",
        description: "Aumenta su ataque (+25%) y golpea con energía solar pura.",
        pulsoCost: 2,
        minRange: 1,
        maxRange: 3,
        cooldown: 2,
        multiplier: 1.35,
        damageType: "physical",
        targetKind: "enemy",
        aoeShape: "single",
        effect: { type: "buff_atk", turns: 2 },
      },
    ],
  },
  {
    id: "comp_kormin",
    name: "Kormin Purificada",
    title: "Eco de la Reina",
    sign: "Capricornio",
    glyph: "♛",
    avatarUrl: "/zodia/assets/zelios/reina-kormin.jpg",
    element: "Fuego",
    rarity: "legendario",
    accent: "#facc15",
    baseHp: 112,
    basePatk: 22,
    baseMatk: 31,
    basePdef: 14,
    baseMdef: 15,
    baseSpd: 40,
    baseCrit: 0.24,
    range: 3,
    weaponLabel: "Cetro Purificado",
    lore: "La antigua soberana liberada de la corrupción. Domina el Juicio de la Reina con robo de vida.",
    skills: [
      ZELIOS_EXTRA_SKILLS.decreto_purificado,
      ZELIOS_EXTRA_SKILLS.llamarada_solar,
    ],
  },
];

export interface CompanionRosterEntry {
  stars: number; // 1..5
  copies: number;
  equipped?: {
    weapon?: Record<string, unknown> | null;
    armor?: Record<string, unknown> | null;
    relic?: Record<string, unknown> | null;
  };
}

export const GACHA_COST_SINGLE = 80;
export const GACHA_COST_MULTI = 350;
export const GACHA_PITY_MAX = 20;

export function getHeroCompanionRoster(
  hero: Record<string, unknown>
): Record<string, CompanionRosterEntry> {
  const raw = (hero?.zeliosCompanions as Record<string, CompanionRosterEntry>) || {};
  if (!raw.comp_dax) {
    return {
      comp_dax: { stars: 1, copies: 1, equipped: {} },
      ...raw,
    };
  }
  return raw;
}

export function getActiveCompanionId(hero: Record<string, unknown>): string {
  const id = String(hero?.activeCompanionId || "comp_dax");
  const roster = getHeroCompanionRoster(hero);
  return roster[id] ? id : "comp_dax";
}

export function rollCompanionGacha(
  hero: Record<string, unknown>,
  pulls: 1 | 5
): {
  hero: Record<string, unknown>;
  results: Array<{
    template: ZeliosCompanionTemplate;
    isNew: boolean;
    newStars: number;
  }>;
  error?: string;
} {
  const cost = pulls === 5 ? GACHA_COST_MULTI : GACHA_COST_SINGLE;
  const polvo = Number(hero?.polvoEstelar || 0);
  if (polvo < cost) {
    return {
      hero,
      results: [],
      error: `Necesitas ${cost} de Polvo Estelar.`,
    };
  }

  let pity = Number(hero?.zeliosPityCount || 0);
  const roster: Record<string, CompanionRosterEntry> = {
    ...getHeroCompanionRoster(hero),
  };
  const results: Array<{
    template: ZeliosCompanionTemplate;
    isNew: boolean;
    newStars: number;
  }> = [];

  for (let i = 0; i < pulls; i++) {
    pity += 1;
    let rarity: "raro" | "epico" | "legendario" = "raro";

    if (pity >= GACHA_PITY_MAX) {
      rarity = "legendario";
      pity = 0;
    } else if (pulls === 5 && i === 4 && !results.some((r) => r.template.rarity !== "raro")) {
      rarity = Math.random() < 0.2 ? "legendario" : "epico";
      if (rarity === "legendario") pity = 0;
    } else {
      const roll = Math.random();
      if (roll < 0.09) {
        rarity = "legendario";
        pity = 0;
      } else if (roll < 0.42) {
        rarity = "epico";
      } else {
        rarity = "raro";
      }
    }

    const pool = ZELIOS_COMPANIONS.filter((c) => c.rarity === rarity);
    const chosen = pool[Math.floor(Math.random() * pool.length)] || ZELIOS_COMPANIONS[0];
    const prev = roster[chosen.id];
    const isNew = !prev;
    const newStars = isNew ? 1 : Math.min(5, prev.stars + 1);
    roster[chosen.id] = {
      stars: newStars,
      copies: (prev?.copies || 0) + 1,
      equipped: prev?.equipped || {},
    };
    results.push({ template: chosen, isNew, newStars });
  }

  return {
    hero: {
      ...hero,
      polvoEstelar: polvo - cost,
      zeliosPityCount: pity,
      zeliosCompanions: roster,
    },
    results,
  };
}

export function buildActiveCompanionUnit(hero: Record<string, unknown>): ZeliosUnit {
  const activeId = getActiveCompanionId(hero);
  const roster = getHeroCompanionRoster(hero);
  const entry = roster[activeId] || { stars: 1, copies: 1, equipped: {} };
  const tpl = ZELIOS_COMPANIONS.find((c) => c.id === activeId) || ZELIOS_COMPANIONS[0];

  const playerLevel = Number(hero?.level || 1);
  const levelScale = 1 + (playerLevel - 1) * 0.065;
  const starScale = 1 + (entry.stars - 1) * 0.12;
  const mult = levelScale * starScale;

  // Sumar equipo asignado al compañero (compatible 100% con Chronicles)
  let eqHp = 0;
  let eqPatk = 0;
  let eqMatk = 0;
  let eqPdef = 0;
  let eqMdef = 0;
  let eqSpd = 0;
  let eqCrit = 0;
  let eqRange = tpl.range;
  let weaponName = tpl.weaponLabel;

  const eq = entry.equipped || {};
  for (const slot of ["weapon", "armor", "relic"] as const) {
    const item = eq[slot];
    if (!item) continue;
    const st = getItemEffectiveStats(item as never) as {
      hp: number;
      patk: number;
      matk: number;
      pdef: number;
      mdef: number;
      spd: number;
      crit: number;
    };
    eqHp += Math.round(st.hp * 0.22);
    eqPatk += Math.round(st.patk * 0.3);
    eqMatk += Math.round(st.matk * 0.3);
    eqPdef += Math.round(st.pdef * 0.25);
    eqMdef += Math.round(st.mdef * 0.25);
    eqSpd += Math.round(st.spd * 0.5);
    eqCrit += st.crit;
    if (slot === "weapon") {
      weaponName = String(item.name || weaponName);
      if (typeof item.weaponRange === "number") eqRange = item.weaponRange;
    }
  }

  const maxHp = Math.round(tpl.baseHp * mult) + eqHp;
  const patk = Math.round(tpl.basePatk * mult) + eqPatk;
  const matk = Math.round(tpl.baseMatk * mult) + eqMatk;
  const pdef = Math.round(tpl.basePdef * mult) + eqPdef;
  const mdef = Math.round(tpl.baseMdef * mult) + eqMdef;
  const spd = Math.round(tpl.baseSpd + (entry.stars - 1) * 2) + eqSpd;

  return {
    id: `zelios-${tpl.id}`,
    name: tpl.name,
    title: `${tpl.title} ${"★".repeat(entry.stars)}`,
    sign: tpl.sign,
    glyph: tpl.glyph,
    avatarUrl: tpl.avatarUrl,
    element: tpl.element,
    team: "zelios",
    isArchitect: tpl.id === "comp_dax",
    accent: tpl.accent,
    pos: { x: 2, y: 5 },
    hp: maxHp,
    maxHp,
    shield: eq.armor ? 12 : 8,
    maxShield: Math.round(maxHp * 0.45),
    patk,
    matk,
    pdef,
    mdef,
    spd,
    critRate: Math.min(0.65, tpl.baseCrit + eqCrit),
    tackle: Math.round(spd * 0.45 + pdef * 1.05),
    dodge: Math.round(spd * 0.65),
    pulso: 3,
    maxPulso: 5,
    deriva: spd >= 46 ? 4 : 3,
    maxDeriva: spd >= 46 ? 4 : 3,
    tension: 1,
    maxTension: 5,
    inertiaDir: null,
    inertiaSteps: 0,
    basicAttackRange: eqRange,
    basicAttackName: weaponName,
    basicAttackType: matk > patk ? "magical" : "physical",
    weaponName,
    basicAttackUsed: false,
    skills: [tpl.skills[0], tpl.skills[1]],
    cooldowns: {},
    status: {
      overloadTurns: 0,
      defBreakTurns: 0,
      slowTurns: 0,
      atkBuffTurns: 0,
      evasionTurns: 0,
      dotTurns: 0,
      dotDamage: 0,
      stunned: false,
      freeStepReady: false,
    },
    alive: true,
  };
}
