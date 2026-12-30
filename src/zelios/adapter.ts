import {
  ALCHEMY_CONSUMABLES_CATALOG,
  ELEMENTAL_AFFINITIES,
  ZODIAC_HERO_CLASSES,
  extractProfilePhoto,
  getEquippedSkills,
  getHeroActivePet,
} from "@/src/components/astral/rpg/rpg-data";
import { calculateHeroTotalStats } from "@/src/components/astral/rpg/rpg-engine";
import { getUnlockedSpellSlots } from "./star-map";
import { computeTreeBonuses } from "./tree-of-life";
import {
  getPetEggBonus,
  isPetIncubatorUnlocked,
  type ZeliosPetEggState,
} from "./pet-incubator";
import type {
  ZeliosConsumableSlot,
  ZeliosElement,
  ZeliosPetSkill,
  ZeliosSkill,
  ZeliosUnit,
} from "./types";

const MELEE_SIGNS = new Set(["Aries", "Tauro", "Leo", "Escorpio", "Capricornio"]);

function toValidElement(el?: string): ZeliosElement {
  if (el === "Fuego" || el === "Tierra" || el === "Aire" || el === "Agua") return el;
  return "Aire";
}

function shortenLabel(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words[0].length >= 4 && words[0].length <= 11) return words[0];
  return name.slice(0, 11);
}

/**
 * Convierte cualquier habilidad del árbol de Chronicles of the Zodia
 * en una habilidad táctica compatible con el tablero 7x7 de Zelios.
 */
export function adaptChroniclesSkill(raw: Record<string, unknown>, signName: string, index: number): ZeliosSkill {
  const name = String(raw?.name || `Técnica ${index + 1}`);
  const desc = String(raw?.desc || "Canaliza energía Zodia contra el objetivo.");
  const damageType: "physical" | "magical" = raw?.damageType === "magical" ? "magical" : "physical";
  const multiplier = typeof raw?.multiplier === "number" ? raw.multiplier : 1.35;
  const eff = (raw?.effect && typeof raw.effect === "object")
    ? (raw.effect as Record<string, unknown>)
    : null;
  const effType = String(eff?.type || "");

  const isMelee = MELEE_SIGNS.has(signName);
  const isSupportOnly = effType === "shield_heal" || effType === "shield" && multiplier <= 1.15;
  const isAoe =
    effType === "burn" ||
    effType === "poison_burst" ||
    effType === "crowd_control" ||
    index === 1 && !isSupportOnly;

  const pulsoCost = Math.max(1, Math.min(3, Number(raw?.etherCost || 2)));
  const maxRange = isSupportOnly ? 3 : isMelee ? 2 : 4;

  let mappedEffect: ZeliosSkill["effect"] | undefined;
  if (effType === "burn" || effType === "lifesteal_burn") {
    mappedEffect = { type: "burn", turns: 2, dot: Math.max(4, Math.round(Number(eff?.dot || 18) * 0.28)) };
  } else if (effType === "poison" || effType === "poison_burst" || effType === "crowd_control") {
    mappedEffect = { type: "poison", turns: 2, dot: Math.max(4, Math.round(Number(eff?.dot || 18) * 0.28)) };
  } else if (effType === "shield_heal") {
    mappedEffect = {
      type: "shield_heal",
      heal: Math.max(14, Math.round(Number(eff?.heal || 100) * 0.22)),
      shield: Math.max(10, Math.round(Number(eff?.shield || 80) * 0.18)),
    };
  } else if (effType === "shield") {
    mappedEffect = {
      type: "shield",
      shield: Math.max(12, Math.round(Number(eff?.value || 120) * 0.16)),
      heal: eff?.heal ? Math.max(8, Math.round(Number(eff.heal) * 0.2)) : 0,
    };
  } else if (effType === "lifesteal") {
    mappedEffect = { type: "lifesteal", ratio: typeof eff?.ratio === "number" ? eff.ratio : 0.45 };
  } else if (effType === "debuff_def") {
    mappedEffect = { type: "debuff_def", turns: 2 };
  } else if (effType === "slow_atk") {
    mappedEffect = { type: "slow_atk", turns: 2 };
  } else if (effType === "stun") {
    mappedEffect = { type: "stun", chance: typeof eff?.chance === "number" ? eff.chance : 0.45 };
  } else if (effType === "evasion") {
    mappedEffect = { type: "evasion", turns: 2 };
  } else if (effType === "buff_atk") {
    mappedEffect = { type: "buff_atk", turns: 2 };
  } else if (isMelee && index === 0) {
    mappedEffect = { type: "push" };
  } else {
    mappedEffect = { type: "overcharge", turns: 2 };
  }

  return {
    id: String(raw?.id || `skill_${signName}_${index}`),
    name,
    shortLabel: shortenLabel(name),
    description: desc,
    pulsoCost,
    minRange: isSupportOnly ? 0 : 1,
    maxRange,
    cooldown: index === 0 ? 1 : 2,
    multiplier,
    damageType,
    targetKind: isSupportOnly ? "ally" : "enemy",
    aoeShape: isAoe && !isSupportOnly ? "cross" : "single",
    hits: typeof raw?.hits === "number" ? raw.hits : 1,
    critBonus: typeof raw?.critBonus === "number" ? raw.critBonus : 0,
    effect: mappedEffect,
  };
}

/**
 * Construye la habilidad táctica de Mascota a partir del compañero equipado en Chronicles.
 */
function adaptPetSkill(hero: Record<string, unknown>): ZeliosPetSkill | null {
  const pet = getHeroActivePet(hero as never) as Record<string, unknown> | null;
  if (!pet) return null;

  const petElem = toValidElement(String(pet.element || hero.element || "Aire"));
  const petLevel = Number(pet.level || 1);
  const name = String(pet.name || "Compañero Astral");
  const emoji = String(pet.emoji || "🐾");
  const skillName = String(pet.skillName || `Eco de ${name}`);
  const desc = String(pet.skillDesc || `Asistencia elemental de ${name} sobre el tablero.`);
  const isSupport =
    petElem === "Agua" ||
    petElem === "Tierra" ||
    name.toLowerCase().includes("medusa") ||
    name.toLowerCase().includes("luna");

  return {
    id: String(pet.id || "pet_assist"),
    name: skillName,
    emoji,
    description: desc,
    targetKind: isSupport ? "ally" : "enemy",
    element: petElem,
    power: Math.round(18 + petLevel * 3),
    aoeShape: isSupport ? "single" : "cross",
    healAmount: isSupport ? Math.round(18 + petLevel * 3) : 0,
    shieldAmount: isSupport ? Math.round(10 + petLevel * 2) : 0,
    tensionCost: 3,
  };
}

/**
 * Convierte el inventario de consumibles de Chronicles en ranuras listas para Zelios.
 */
export function adaptHeroConsumables(hero: Record<string, unknown>): ZeliosConsumableSlot[] {
  const rawInv = (hero?.consumables && typeof hero.consumables === "object")
    ? (hero.consumables as Record<string, number>)
    : {};

  const slots: ZeliosConsumableSlot[] = [];

  for (const item of ALCHEMY_CONSUMABLES_CATALOG as Array<Record<string, unknown>>) {
    const id = String(item.id);
    const qty = Number(rawInv[id] || 0);
    if (qty <= 0) continue;

    const itemName = String(item.name || "Elixir");
    const lower = itemName.toLowerCase();
    let effect: ZeliosConsumableSlot["effect"] = "heal";
    let value = 32;

    if (lower.includes("éter") || lower.includes("ether") || lower.includes("pulso") || lower.includes("maná")) {
      effect = "pulso";
      value = 2;
    } else if (lower.includes("escudo") || lower.includes("aegis") || lower.includes("titan")) {
      effect = "shield";
      value = 24;
    } else if (lower.includes("purif") || lower.includes("loto") || lower.includes("antídoto")) {
      effect = "purify";
      value = 18;
    } else {
      effect = "heal";
      value = lower.includes("mayor") || lower.includes("suprem") ? 48 : 30;
    }

    slots.push({
      id,
      name: itemName,
      emoji: String(item.emoji || "🧪"),
      effect,
      value,
      qty,
      desc: String(item.description || item.desc || "Consumible de alquimia"),
    });
  }

  // Si el héroe todavía no ha comprado pociones, dar 1 Frasco de Zodia Puro táctico para probar el sistema
  if (slots.length === 0) {
    slots.push({
      id: "zelios_starter_vial",
      name: "Vial de Zodia Puro",
      emoji: "💠",
      effect: "heal",
      value: 28,
      qty: 1,
      desc: "Suministro táctico de Dax: restaura 28 HP y limpia corrupción.",
    });
  }

  return slots.slice(0, 4);
}

function inferWeaponProfile(
  hero: Record<string, unknown>,
  fallbackType: "physical" | "magical" | "elemental"
): { weaponName: string; range: number; damageType: "physical" | "magical" | "elemental" } {
  const eq = (hero?.equipped as Record<string, Record<string, unknown> | null> | undefined)?.weapon;
  if (!eq) {
    return { weaponName: "Puños de Zodia", range: 2, damageType: fallbackType };
  }
  const name = String(eq.name || "Arma equipada");
  const lower = name.toLowerCase();
  const isMagic =
    eq.damageType === "magical" ||
    lower.includes("báculo") ||
    lower.includes("varita") ||
    lower.includes("cetro") ||
    lower.includes("orbe") ||
    lower.includes("grimorio") ||
    lower.includes("arpa") ||
    lower.includes("lira");
  let range = 2;
  if (typeof eq.weaponRange === "number" && eq.weaponRange >= 1) {
    range = eq.weaponRange;
  } else if (lower.includes("arco") || lower.includes("ballesta") || lower.includes("estrella") || lower.includes("cometa") || lower.includes("orbe")) {
    range = 4;
  } else if (isMagic || lower.includes("lanza") || lower.includes("tridente")) {
    range = 3;
  }
  return { weaponName: name, range, damageType: isMagic ? "magical" : "physical" };
}

/**
 * Construye la unidad táctica del jugador en Zelios reutilizando 100% sus stats reales,
 * equipo forjado, gemas, conjunto activo, árbol de habilidades y mascota de Chronicles.
 */
export function buildPlayerZeliosUnit(hero: Record<string, unknown>, userProfile?: Record<string, unknown>): ZeliosUnit {
  const signName = String(hero?.sign || userProfile?.sign || "Aries");
  const heroClass = (ZODIAC_HERO_CLASSES as Record<string, Record<string, unknown>>)[signName] || ZODIAC_HERO_CLASSES.Aries;
  const element = toValidElement(String(hero?.element || heroClass.element || "Fuego"));
  const elemMeta = (ELEMENTAL_AFFINITIES as Record<string, { color: string }>)[element] || ELEMENTAL_AFFINITIES.Fuego;

  const totals = calculateHeroTotalStats(hero as never) as {
    maxHp: number;
    patk: number;
    matk: number;
    pdef: number;
    mdef: number;
    spd: number;
    critRate: number;
  };

  const heroLevel = Math.max(1, Number(hero?.level || 1));
  const clearedCount = Array.isArray(hero?.zeliosClearedChapters) ? hero.zeliosClearedChapters.length : 0;
  const treeBonuses = computeTreeBonuses(hero?.zeliosTreeNodes);
  const petUnlocked = isPetIncubatorUnlocked(heroLevel, clearedCount);
  const petBonus = getPetEggBonus(
    hero?.zeliosPetEgg as ZeliosPetEggState | null | undefined,
    petUnlocked
  );

  // Escalado táctico equilibrado + bonos reales del Árbol de la Vida y Mascota incubada
  const scaledMaxHp = Math.max(82, Math.round(totals.maxHp * 0.24) + treeBonuses.hp + petBonus.hp);
  const scaledPatk = Math.max(14, Math.round(totals.patk * 0.34) + treeBonuses.patk);
  const scaledMatk = Math.max(14, Math.round(totals.matk * 0.34) + treeBonuses.matk + petBonus.matk);
  const scaledPdef = Math.max(6, Math.round(totals.pdef * 0.28) + treeBonuses.pdef);
  const scaledMdef = Math.max(6, Math.round(totals.mdef * 0.28) + treeBonuses.mdef);
  const totalSpd = totals.spd + treeBonuses.spd + petBonus.spd;
  const deriva = totalSpd >= 48 ? 4 : 3;

  const unlockedSpellSlots = getUnlockedSpellSlots(heroLevel);
  const zodiaRegen = Math.min(5, Math.max(1, (heroLevel >= 3 ? 2 : 1) + treeBonuses.zodiaRegen));
  const maxPulso = (heroLevel >= 5 ? 6 : 5) + treeBonuses.maxPulso;

  const equippedRaw = getEquippedSkills(hero as never) as Array<Record<string, unknown>>;
  const fallbackSkill0 = heroClass.skill as Record<string, unknown>;
  const fallbackSkill1 = heroClass.ultimate as Record<string, unknown>;
  const adaptedSkills: ZeliosSkill[] = [
    adaptChroniclesSkill(equippedRaw[0] || fallbackSkill0, signName, 0),
    adaptChroniclesSkill(equippedRaw[1] || fallbackSkill1, signName, 1),
  ];

  // Ranura 3 (desbloqueada en Nv.3)
  if (unlockedSpellSlots >= 3) {
    adaptedSkills.push(
      equippedRaw[2]
        ? adaptChroniclesSkill(equippedRaw[2], signName, 2)
        : {
            id: `zodia_pulse_${element.toLowerCase()}`,
            name: `Pulso de ${element}`,
            shortLabel: "Pulso",
            description: `Descarga elemental de ${element} a distancia que ignora Línea de Visión.`,
            pulsoCost: 2,
            minRange: 1,
            maxRange: 4,
            cooldown: 2,
            multiplier: 1.25,
            damageType: "elemental",
            targetKind: "enemy",
            aoeShape: "single",
            requiresLoS: false,
            effect: { type: "overcharge", turns: 2 },
          }
    );
  }

  // Ranura 4 (desbloqueada en Nv.5)
  if (unlockedSpellSlots >= 4) {
    adaptedSkills.push(
      equippedRaw[3]
        ? adaptChroniclesSkill(equippedRaw[3], signName, 3)
        : {
            id: `zodia_ward_${element.toLowerCase()}`,
            name: "Égida Zodia",
            shortLabel: "Égida",
            description: "Canaliza tu Zodia interior para ganar Escudo y curarte.",
            pulsoCost: 2,
            minRange: 0,
            maxRange: 2,
            cooldown: 3,
            multiplier: 1.0,
            damageType: "elemental",
            targetKind: "ally",
            aoeShape: "single",
            requiresLoS: false,
            effect: { type: "shield_heal", shield: 18, heal: 14 },
          }
    );
  }

  const basicRaw = heroClass.basicAttack as Record<string, unknown> | undefined;
  const fallbackType: "physical" | "elemental" =
    basicRaw?.damageType === "magical" || basicRaw?.damageType === "elemental" ? "elemental" : "physical";
  const weapon = inferWeaponProfile(hero, fallbackType);
  const avatarUrl = String(hero?.avatarUrl || extractProfilePhoto(userProfile as never) || "");

  return {
    id: "zelios-player",
    name: String(hero?.name || userProfile?.nombre_actual || "Mave"),
    title: String(heroClass.title || "Zelio Elegido"),
    sign: signName,
    glyph: String(heroClass.symbol || "✦"),
    avatarUrl: avatarUrl || undefined,
    element,
    team: "zelios",
    isPlayerHero: true,
    accent: elemMeta.color || "#22d3ee",
    pos: { x: 1, y: 5 },
    hp: scaledMaxHp,
    maxHp: scaledMaxHp,
    shield: (hero?.equipped as Record<string, unknown> | undefined)?.armor ? 10 : 0,
    maxShield: Math.round(scaledMaxHp * 0.45),
    patk: scaledPatk,
    matk: scaledMatk,
    pdef: scaledPdef,
    mdef: scaledMdef,
    spd: totalSpd,
    critRate: Math.min(0.75, (totals.critRate || 0.16) + treeBonuses.critRate),
    tackle: Math.round(totalSpd * 0.45 + scaledPdef * 1.1 + treeBonuses.tackle),
    dodge: Math.round(totalSpd * 0.68 + treeBonuses.dodge),
    pulso: Math.min(maxPulso, 3 + Math.min(1, treeBonuses.maxPulso)),
    maxPulso,
    zodiaRegen,
    unlockedSpellSlots,
    deriva,
    maxDeriva: deriva,
    tension: 1,
    maxTension: 5,
    inertiaDir: null,
    inertiaSteps: 0,
    basicAttackRange: weapon.range,
    basicAttackName: String(basicRaw?.name || weapon.weaponName),
    basicAttackType: weapon.damageType,
    weaponName: weapon.weaponName,
    basicAttackUsed: false,
    skills: adaptedSkills,
    cooldowns: {},
    petSkill: adaptPetSkill(hero),
    petUsedThisBattle: false,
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

/**
 * Construye al aliado icónico de la historia: Dax, maestro Arquitecto.
 * Despliega barreras de Zodia plateado y discos electromagnéticos tácticos.
 */
export function buildDaxAllyUnit(playerLevel = 1): ZeliosUnit {
  const scale = 1 + (playerLevel - 1) * 0.06;
  const maxHp = Math.round(92 * scale);

  return {
    id: "zelios-dax",
    name: "Dax",
    title: "Arquitecto de Zodia",
    sign: "Acuario",
    glyph: "⚙",
    avatarUrl: "/zodia/assets/zelios/dax.jpg",
    element: "Aire",
    team: "zelios",
    isArchitect: true,
    accent: "#38bdf8",
    pos: { x: 2, y: 5 },
    hp: maxHp,
    maxHp,
    shield: 8,
    maxShield: 40,
    patk: Math.round(16 * scale),
    matk: Math.round(20 * scale),
    pdef: Math.round(11 * scale),
    mdef: Math.round(12 * scale),
    spd: 38,
    critRate: 0.18,
    tackle: 24,
    dodge: 29,
    pulso: 3,
    maxPulso: 5,
    deriva: 3,
    maxDeriva: 3,
    tension: 1,
    maxTension: 5,
    inertiaDir: null,
    inertiaSteps: 0,
    basicAttackRange: 2,
    basicAttackName: "Proyectil Rúnico",
    basicAttackType: "magical",
    weaponName: "Guantes de Arquitecto",
    basicAttackUsed: false,
    skills: [
      {
        id: "dax_discos",
        name: "Discos Magnéticos",
        shortLabel: "Discos EM",
        description: "Ralentiza al enemigo (-1 deriva), marca Sobrecarga (+25% daño) y hace daño mágico.",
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
        description: "Despliega un escudo de artefacto sobre un aliado (+22 escudo) y restaura +12 HP.",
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
