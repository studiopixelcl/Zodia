import {
  BOARD_SIZE,
  clamp,
  getCrossTiles,
  getDirectionVector,
  inBounds,
  isStraightLine,
  manhattan,
  samePos,
  stepToDirection,
} from "@/src/game/utils";
import { EQUIPMENT_CATALOG } from "@/src/components/astral/rpg/rpg-data";
import {
  adaptHeroConsumables,
  buildPlayerZeliosUnit,
} from "./adapter";
import { buildActiveCompanionUnit } from "./companions";
import { ZELIOS_ARSENAL_CATALOG } from "./arsenal";
import { resolveElementalReaction } from "./reactions";
import type {
  BoardPos,
  ZeliosAction,
  ZeliosChapter,
  ZeliosElement,
  ZeliosFx,
  ZeliosLogEntry,
  ZeliosMatchState,
  ZeliosPreview,
  ZeliosSkill,
  ZeliosTileEffect,
  ZeliosUnit,
} from "./types";

const ELEMENT_STRONG: Record<ZeliosElement, ZeliosElement> = {
  Fuego: "Tierra",
  Tierra: "Aire",
  Aire: "Agua",
  Agua: "Fuego",
};

/** Pseudo-aleatorio determinista ligero basado en secuencia para evitar Math.random en el engine. */
function detRoll(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function getElementalAdvantage(
  atk: ZeliosElement,
  def: ZeliosElement
): "super" | "resist" | "neutral" {
  if (ELEMENT_STRONG[atk] === def) return "super";
  if (ELEMENT_STRONG[def] === atk) return "resist";
  return "neutral";
}

export function getElementalMult(atk: ZeliosElement, def: ZeliosElement): number {
  const adv = getElementalAdvantage(atk, def);
  if (adv === "super") return 1.35;
  if (adv === "resist") return 0.75;
  return 1.0;
}

export function getElementRelations(el: ZeliosElement): {
  strongAgainst: ZeliosElement;
  weakAgainst: ZeliosElement;
} {
  const strongAgainst = ELEMENT_STRONG[el];
  const weakAgainst = (Object.keys(ELEMENT_STRONG) as ZeliosElement[]).find(
    (k) => ELEMENT_STRONG[k] === el
  ) as ZeliosElement;
  return { strongAgainst, weakAgainst };
}

export function getUnitById(state: ZeliosMatchState, id: string): ZeliosUnit | undefined {
  return state.units.find((u) => u.id === id);
}

export function getActiveUnit(state: ZeliosMatchState): ZeliosUnit | undefined {
  return getUnitById(state, state.activeUnitId);
}

export function getUnitAt(state: ZeliosMatchState, pos: BoardPos): ZeliosUnit | undefined {
  return state.units.find((u) => u.alive && samePos(u.pos, pos));
}

export function getTileEffect(
  state: ZeliosMatchState,
  pos: BoardPos
): ZeliosTileEffect | undefined {
  return state.tiles.find((t) => samePos(t.pos, pos));
}

export function getTileTension(state: ZeliosMatchState, pos: BoardPos): number {
  const tile = getTileEffect(state, pos);
  if (!tile) return 0;
  if (tile.kind === "zodia_pure") return clamp(tile.intensity, 1, 3);
  return 0;
}

function isCoverAt(state: ZeliosMatchState, pos: BoardPos): boolean {
  return state.tiles.some((t) => t.kind === "cover" && samePos(t.pos, pos));
}

function cloneState(state: ZeliosMatchState): ZeliosMatchState {
  return {
    ...state,
    units: state.units.map((u) => ({
      ...u,
      pos: { ...u.pos },
      cooldowns: { ...u.cooldowns },
      status: { ...u.status },
      petSkill: u.petSkill ? { ...u.petSkill } : null,
    })),
    tiles: state.tiles.map((t) => ({ ...t, pos: { ...t.pos } })),
    consumables: state.consumables.map((c) => ({ ...c })),
    turnOrder: [...state.turnOrder],
    log: [...state.log],
    fx: [...state.fx],
  };
}

function pushLog(
  state: ZeliosMatchState,
  message: string,
  tone: ZeliosLogEntry["tone"],
  actor?: string
): void {
  state.seq += 1;
  state.log.unshift({
    seq: state.seq,
    turn: state.turnNumber,
    message,
    tone,
    actor,
  });
  if (state.log.length > 60) state.log.length = 60;
}

function pushFx(
  state: ZeliosMatchState,
  kind: ZeliosFx["kind"],
  pos: BoardPos,
  value: string,
  color: string,
  fromPos?: BoardPos,
  element?: ZeliosElement
): void {
  state.seq += 1;
  state.fx.push({
    seq: state.seq,
    kind,
    pos: { ...pos },
    fromPos: fromPos ? { ...fromPos } : undefined,
    element,
    value,
    color,
  });
  if (state.fx.length > 48) state.fx.splice(0, state.fx.length - 48);
}

function checkOutcome(state: ZeliosMatchState): void {
  const zeliosAlive = state.units.some((u) => u.team === "zelios" && u.alive);
  const imperioAlive = state.units.some((u) => u.team === "imperio" && u.alive);
  if (!imperioAlive) {
    state.phase = "victory";
    pushLog(state, "¡Victoria! El sector ha sido purificado de Zodia corrupto.", "astral");
  } else if (!zeliosAlive) {
    state.phase = "defeat";
    pushLog(state, "El escuadrón Zelio ha caído. Reajusta tu equipo y reintenta.", "corrupt");
  }
}

export interface CreateBattleOptions {
  skipSetup?: boolean;
  includeDax?: boolean;
  isSandbox?: boolean;
  controlAllTeams?: boolean;
}

export function createZeliosBattle(
  chapter: ZeliosChapter,
  hero: Record<string, unknown>,
  userProfile?: Record<string, unknown>,
  options?: CreateBattleOptions
): ZeliosMatchState {
  const boardSize = chapter.boardSize || BOARD_SIZE;
  const defaultSpawns: BoardPos[] = [
    { x: 1, y: boardSize - 2 },
    { x: 2, y: boardSize - 2 },
    { x: 0, y: boardSize - 2 },
    { x: 1, y: boardSize - 1 },
    { x: 2, y: boardSize - 1 },
  ];
  const playerSpawnTiles = (chapter.playerSpawnTiles?.length
    ? chapter.playerSpawnTiles
    : defaultSpawns
  ).filter((p) => inBounds(p, boardSize));

  const playerUnit = buildPlayerZeliosUnit(hero, userProfile);
  playerUnit.pos = { ...(playerSpawnTiles[0] || { x: 1, y: boardSize - 2 }) };

  const includeDax = options?.includeDax !== false;
  const daxUnit = includeDax ? buildActiveCompanionUnit(hero) : null;
  if (daxUnit) {
    daxUnit.pos = { ...(playerSpawnTiles[1] || { x: 2, y: boardSize - 2 }) };
  }

const ENEMY_AVATAR_MAP: Record<string, string> = {
  kormin_sombra: "/zodia/assets/zelios/reina-kormin.jpg",
  bestia_1: "/zodia/assets/zelios/bestia-cristalizada.jpg",
};

function resolveEnemyAvatar(id: string): string | undefined {
  if (ENEMY_AVATAR_MAP[id]) return ENEMY_AVATAR_MAP[id];
  for (const [key, url] of Object.entries(ENEMY_AVATAR_MAP)) {
    if (id.includes(key)) return url;
  }
  return undefined;
}

  const enemyUnits: ZeliosUnit[] = chapter.enemies.map((e) => ({
    id: e.id,
    name: e.name,
    title: e.title,
    sign: e.sign,
    glyph: e.glyph,
    avatarUrl: resolveEnemyAvatar(e.id),
    element: e.element,
    team: "imperio",
    isBoss: e.isBoss,
    isPillar: e.isPillar,
    accent: e.accent,
    pos: {
      x: clamp(e.pos.x, 0, boardSize - 1),
      y: clamp(e.pos.y, 0, boardSize - 1),
    },
    hp: e.hp,
    maxHp: e.hp,
    shield: e.isBoss ? 12 : 0,
    maxShield: Math.round(e.hp * 0.4),
    patk: e.patk,
    matk: e.matk,
    pdef: e.pdef,
    mdef: e.mdef,
    spd: e.spd,
    critRate: e.critRate,
    tackle: Math.round(e.spd * 0.4 + e.pdef * 1.15 + (e.isBoss ? 6 : 0)),
    dodge: Math.round(e.spd * 0.62),
    pulso: 3,
    maxPulso: 5,
    deriva: e.isPillar ? 0 : 3,
    maxDeriva: e.isPillar ? 0 : 3,
    tension: 1,
    maxTension: 5,
    inertiaDir: null,
    inertiaSteps: 0,
    basicAttackRange: e.range,
    basicAttackName: e.isPillar ? "Rayo Extractor" : "Golpe Imperial",
    basicAttackType: e.matk > e.patk ? "elemental" : "physical",
    weaponName: e.isPillar ? "Emisor Corrupto" : "Armamento Imperial",
    basicAttackUsed: false,
    skills: [e.skills[0], e.skills[1]],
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
  }));

  const units = daxUnit ? [playerUnit, daxUnit, ...enemyUnits] : [playerUnit, ...enemyUnits];
  const turnOrder = [...units]
    .sort((a, b) => {
      if (b.spd !== a.spd) return b.spd - a.spd;
      if (a.isPlayerHero) return -1;
      if (b.isPlayerHero) return 1;
      return a.id.localeCompare(b.id);
    })
    .map((u) => u.id);

  const tiles: ZeliosTileEffect[] = chapter.initialTiles
    .filter((t) => inBounds(t.pos, boardSize))
    .map((t, idx) => ({
      id: `tile_${chapter.id}_${idx}`,
      kind: t.kind,
      pos: { ...t.pos },
      intensity: t.intensity ?? (t.kind === "zodia_pure" ? 1 : 0),
      turnsLeft: t.turnsLeft ?? (t.persistent ? -1 : 4),
      persistent: Boolean(t.persistent),
      label: t.label,
    }));

  const state: ZeliosMatchState = {
    id: `zelios_${chapter.id}_${Date.now()}`,
    chapterId: chapter.id,
    chapterTitle: chapter.title,
    boardSize,
    phase: options?.skipSetup ? "active" : "setup",
    isSandbox: options?.isSandbox,
    controlAllTeams: options?.controlAllTeams,
    playerSpawnTiles,
    turnNumber: 1,
    roundNumber: 1,
    turnOrder,
    activeUnitIndex: 0,
    activeUnitId: turnOrder[0],
    units,
    tiles,
    consumables: adaptHeroConsumables(hero),
    itemsUsedCount: 0,
    maxItemsPerBattle: 2,
    log: [],
    fx: [],
    seq: 1,
    rewardsClaimed: false,
  };

  pushLog(
    state,
    `Capítulo ${chapter.number}: ${chapter.title} — ¡Guantes de Zodia sincronizados!`,
    "astral"
  );
  return state;
}

function isTileBlockingLoS(state: ZeliosMatchState, pos: BoardPos): boolean {
  if (isCoverAt(state, pos)) return true;
  if (getUnitAt(state, pos)) return true;
  return false;
}

/**
 * Línea de Visión (LdV / LoS) estilo Dofus / Wakfu.
 * Traza un rayo centro-a-centro y devuelve la primera casilla intermedia que bloquea
 * (obstáculo `cover` o unidad viva), o `null` si la línea de visión está despejada.
 */
export function getLineOfSightBlocker(
  state: ZeliosMatchState,
  from: BoardPos,
  to: BoardPos
): BoardPos | null {
  if (samePos(from, to)) return null;
  const dist = manhattan(from, to);
  if (dist <= 1) return null;

  const x0 = from.x + 0.5;
  const y0 = from.y + 0.5;
  const x1 = to.x + 0.5;
  const y1 = to.y + 0.5;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy)) * 12;

  const checked = new Set<string>();
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const fx = x0 + dx * t;
    const fy = y0 + dy * t;
    const gx = Math.floor(fx);
    const gy = Math.floor(fy);

    // Ignorar bordes ultra-finos en esquina exacta para diagonales justas
    const fracX = fx - gx;
    const fracY = fy - gy;
    if ((fracX < 0.03 || fracX > 0.97) && (fracY < 0.03 || fracY > 0.97)) continue;

    if ((gx === from.x && gy === from.y) || (gx === to.x && gy === to.y)) continue;
    const key = `${gx},${gy}`;
    if (checked.has(key)) continue;
    checked.add(key);

    if (!inBounds({ x: gx, y: gy }, state.boardSize)) continue;
    if (isTileBlockingLoS(state, { x: gx, y: gy })) {
      return { x: gx, y: gy };
    }
  }
  return null;
}

export function hasLineOfSight(
  state: ZeliosMatchState,
  from: BoardPos,
  to: BoardPos
): boolean {
  return getLineOfSightBlocker(state, from, to) === null;
}

const ORTHO_DIRS: ReadonlyArray<{ dx: number; dy: number }> = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

/**
 * Encuentra el camino real rodeando obstáculos (`cover`) y unidades vivas (BFS estilo Dofus/Wakfu).
 * Devuelve las casillas desde el primer paso hasta `to`, o `[]` si no es alcanzable.
 */
export function findMovePath(
  state: ZeliosMatchState,
  unit: ZeliosUnit,
  to: BoardPos
): BoardPos[] {
  if (!unit.alive || unit.isPillar || samePos(unit.pos, to)) return [];
  if (!inBounds(to, state.boardSize)) return [];
  if (isCoverAt(state, to) || getUnitAt(state, to)) return [];

  const maxSteps = unit.deriva + (unit.status.freeStepReady ? 1 : 0);
  if (maxSteps <= 0) return [];

  const startKey = `${unit.pos.x},${unit.pos.y}`;
  const targetKey = `${to.x},${to.y}`;
  const queue: Array<{ pos: BoardPos; dist: number }> = [{ pos: unit.pos, dist: 0 }];
  const parent = new Map<string, BoardPos | null>([[startKey, null]]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist >= maxSteps) continue;

    for (const d of ORTHO_DIRS) {
      const next: BoardPos = { x: cur.pos.x + d.dx, y: cur.pos.y + d.dy };
      if (!inBounds(next, state.boardSize)) continue;
      const nKey = `${next.x},${next.y}`;
      if (parent.has(nKey)) continue;
      if (isCoverAt(state, next)) continue;
      if (getUnitAt(state, next)) continue;

      parent.set(nKey, cur.pos);
      if (nKey === targetKey) {
        const path: BoardPos[] = [];
        let node: BoardPos | null = next;
        while (node && !samePos(node, unit.pos)) {
          path.unshift(node);
          node = parent.get(`${node.x},${node.y}`) || null;
        }
        return path;
      }
      queue.push({ pos: next, dist: cur.dist + 1 });
    }
  }
  return [];
}

/**
 * Placaje / Huida estilo Dofus / Wakfu:
 * Si un enemigo vivo está pegado (manhattan === 1) y su Placaje supera la Huida de la unidad,
 * salir del cuerpo a cuerpo cuesta +1 PM extra.
 */
export function getMoveTacklePenalty(state: ZeliosMatchState, unit: ZeliosUnit): number {
  if (!unit.alive || unit.isPillar) return 0;
  let penalty = 0;
  for (const other of state.units) {
    if (!other.alive || other.team === unit.team) continue;
    if (manhattan(unit.pos, other.pos) === 1 && other.tackle > unit.dodge) {
      penalty = 1;
      break;
    }
  }
  return penalty;
}

export function getMoveCost(unit: ZeliosUnit, to: BoardPos, state?: ZeliosMatchState): number {
  const pathLen = state ? findMovePath(state, unit, to).length : manhattan(unit.pos, to);
  if (pathLen <= 0) return 0;
  const tacklePen = state ? getMoveTacklePenalty(state, unit) : 0;
  const raw = pathLen + tacklePen;
  if (unit.status.freeStepReady) return Math.max(0, raw - 1);
  return raw;
}

export function getAvailableMoves(state: ZeliosMatchState, unit: ZeliosUnit): BoardPos[] {
  if (!unit.alive || unit.isPillar) return [];
  const tacklePen = getMoveTacklePenalty(state, unit);
  const maxSteps = unit.deriva + (unit.status.freeStepReady ? 1 : 0) - tacklePen;
  if (maxSteps <= 0) return [];

  const result: BoardPos[] = [];
  const startKey = `${unit.pos.x},${unit.pos.y}`;
  const queue: Array<{ pos: BoardPos; dist: number }> = [{ pos: unit.pos, dist: 0 }];
  const visited = new Set<string>([startKey]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist >= maxSteps) continue;

    for (const d of ORTHO_DIRS) {
      const next: BoardPos = { x: cur.pos.x + d.dx, y: cur.pos.y + d.dy };
      if (!inBounds(next, state.boardSize)) continue;
      const nKey = `${next.x},${next.y}`;
      if (visited.has(nKey)) continue;
      if (isCoverAt(state, next)) continue;
      if (getUnitAt(state, next)) continue;

      visited.add(nKey);
      result.push(next);
      queue.push({ pos: next, dist: cur.dist + 1 });
    }
  }
  return result;
}

export function getBasicAttackTargets(state: ZeliosMatchState, unit: ZeliosUnit): BoardPos[] {
  if (!unit.alive || unit.basicAttackUsed) return [];
  const targets: BoardPos[] = [];
  for (const other of state.units) {
    if (!other.alive || other.team === unit.team) continue;
    const dist = manhattan(unit.pos, other.pos);
    if (dist >= 1 && dist <= unit.basicAttackRange && hasLineOfSight(state, unit.pos, other.pos)) {
      targets.push({ ...other.pos });
    }
  }
  return targets;
}

export function canUseSkill(unit: ZeliosUnit, skillIndex: number): { ok: boolean; reason?: string } {
  if (!unit.alive) return { ok: false, reason: "Unidad caída" };
  const skill = unit.skills[skillIndex];
  if (!skill) return { ok: false, reason: "Habilidad no disponible" };
  const cd = unit.cooldowns[skill.id] || 0;
  if (cd > 0) return { ok: false, reason: `Recarga: ${cd}T` };
  if (unit.pulso < skill.pulsoCost) return { ok: false, reason: `Requiere ${skill.pulsoCost} pulso` };
  return { ok: true };
}

export function getSkillTargets(
  state: ZeliosMatchState,
  unit: ZeliosUnit,
  skillIndex: number
): BoardPos[] {
  const check = canUseSkill(unit, skillIndex);
  if (!check.ok) return [];
  const skill = unit.skills[skillIndex];
  const needsLoS = skill.requiresLoS !== false;
  const targets: BoardPos[] = [];

  for (let y = 0; y < state.boardSize; y++) {
    for (let x = 0; x < state.boardSize; x++) {
      const pos = { x, y };
      const dist = manhattan(unit.pos, pos);
      if (dist < skill.minRange || dist > skill.maxRange) continue;
      if (needsLoS && !hasLineOfSight(state, unit.pos, pos)) continue;
      if (skill.targetKind === "enemy") {
        const occ = getUnitAt(state, pos);
        if (skill.aoeShape === "cross") {
          if (occ && occ.team !== unit.team) targets.push(pos);
          else if (
            getCrossTiles(pos, state.boardSize).some((p) => {
              const u = getUnitAt(state, p);
              return u && u.team !== unit.team;
            })
          ) {
            targets.push(pos);
          }
        } else if (occ && occ.team !== unit.team) {
          targets.push(pos);
        }
      } else if (skill.targetKind === "ally") {
        const occ = getUnitAt(state, pos);
        if (occ && occ.team === unit.team) targets.push(pos);
      } else {
        targets.push(pos);
      }
    }
  }
  return targets;
}

/**
 * Devuelve las casillas dentro del alcance nominal cuya Línea de Visión (LdV) está bloqueada
 * por un obstáculo (`cover`) o por otra unidad viva.
 */
export function getBlockedLoSTiles(
  state: ZeliosMatchState,
  unit: ZeliosUnit,
  mode: "move" | "attack" | "skill-0" | "skill-1" | "skill-2" | "skill-3" | "pet" | "item"
): BoardPos[] {
  if (!unit.alive || mode === "move" || mode === "item" || mode === "pet") return [];

  let minRange = 1;
  let maxRange = 0;
  let needsLoS = true;

  if (mode === "attack") {
    minRange = 1;
    maxRange = unit.basicAttackRange;
  } else {
    const idx = Number(mode.replace("skill-", "")) || 0;
    const skill = unit.skills[idx];
    if (!skill) return [];
    minRange = skill.minRange;
    maxRange = skill.maxRange;
    needsLoS = skill.requiresLoS !== false;
  }

  if (!needsLoS) return [];

  const blocked: BoardPos[] = [];
  for (let y = 0; y < state.boardSize; y++) {
    for (let x = 0; x < state.boardSize; x++) {
      const pos = { x, y };
      const dist = manhattan(unit.pos, pos);
      if (dist < minRange || dist > maxRange) continue;
      if (!hasLineOfSight(state, unit.pos, pos)) {
        blocked.push(pos);
      }
    }
  }
  return blocked;
}

/**
 * Devuelve TODAS las casillas dentro del alcance nominal del ataque/habilidad/mascota
 * (aunque no haya un enemigo parado ahí todavía), para visualizar el rango completo en el tablero.
 */
export function getRangeFootprintTiles(
  state: ZeliosMatchState,
  unit: ZeliosUnit,
  mode: "move" | "attack" | "skill-0" | "skill-1" | "skill-2" | "skill-3" | "pet" | "item"
): BoardPos[] {
  if (!unit.alive || mode === "move" || mode === "item") return [];

  let minRange = 1;
  let maxRange = 0;

  if (mode === "attack") {
    minRange = 1;
    maxRange = unit.basicAttackRange;
  } else if (mode.startsWith("skill-")) {
    const idx = Number(mode.replace("skill-", "")) || 0;
    const skill = unit.skills[idx];
    if (!skill) return [];
    minRange = skill.minRange;
    maxRange = skill.maxRange;
  } else if (mode === "pet") {
    if (!unit.petSkill) return [];
    minRange = unit.petSkill.targetKind === "self" ? 0 : 0;
    maxRange = state.boardSize * 2;
  }

  const out: BoardPos[] = [];
  for (let y = 0; y < state.boardSize; y++) {
    for (let x = 0; x < state.boardSize; x++) {
      const pos = { x, y };
      const dist = manhattan(unit.pos, pos);
      if (dist >= minRange && dist <= maxRange) {
        out.push(pos);
      }
    }
  }
  return out;
}

export function canUsePet(unit: ZeliosUnit): { ok: boolean; reason?: string } {
  if (!unit.petSkill) return { ok: false, reason: "Sin mascota equipada" };
  if (unit.petUsedThisBattle) return { ok: false, reason: "Ya invocada en esta batalla" };
  if (unit.tension < unit.petSkill.tensionCost) {
    return { ok: false, reason: `Requiere ${unit.petSkill.tensionCost} tensión` };
  }
  return { ok: true };
}

export function getPetTargets(state: ZeliosMatchState, unit: ZeliosUnit): BoardPos[] {
  const check = canUsePet(unit);
  if (!check.ok || !unit.petSkill) return [];
  const targets: BoardPos[] = [];
  for (const other of state.units) {
    if (!other.alive) continue;
    if (unit.petSkill.targetKind === "enemy" && other.team !== unit.team) {
      targets.push({ ...other.pos });
    } else if (unit.petSkill.targetKind === "ally" && other.team === unit.team) {
      targets.push({ ...other.pos });
    } else if (unit.petSkill.targetKind === "self" && other.id === unit.id) {
      targets.push({ ...other.pos });
    }
  }
  return targets;
}

function estimateRawDamage(
  state: ZeliosMatchState,
  attacker: ZeliosUnit,
  defender: ZeliosUnit,
  damageType: "physical" | "magical" | "elemental",
  multiplier: number,
  flatBonus = 0
): { dmg: number; resonance: boolean; advantage: "super" | "resist" | "neutral" } {
  const isElemental = damageType === "magical" || damageType === "elemental";
  const atkStat = isElemental ? attacker.matk : attacker.patk;
  const rawDef = isElemental ? defender.mdef : defender.pdef;
  const defMult = defender.status.defBreakTurns > 0 ? 0.7 : 1.0;
  const defStat = rawDef * defMult;

  const base = Math.max(5, atkStat * multiplier - defStat * 0.48 + flatBonus);
  const atkBuff = attacker.status.atkBuffTurns > 0 ? 1.25 : 1.0;
  const overload = defender.status.overloadTurns > 0 ? 1.25 : 1.0;
  const advantage = getElementalAdvantage(attacker.element, defender.element);
  const elemMult = getElementalMult(attacker.element, defender.element);

  const onPure = getTileEffect(state, attacker.pos)?.kind === "zodia_pure";
  const onCorrupt =
    attacker.team === "zelios" && getTileEffect(state, attacker.pos)?.kind === "zodia_corrupt";
  const resonance = onPure && getTileTension(state, attacker.pos) >= 2;
  const resMult = resonance ? 1.22 : onPure ? 1.1 : onCorrupt ? 0.9 : 1.0;

  const dmg = Math.max(3, Math.round(base * atkBuff * overload * elemMult * resMult));
  return { dmg, resonance, advantage };
}

function applyDamageToUnit(
  state: ZeliosMatchState,
  target: ZeliosUnit,
  rawDamage: number,
  isCrit: boolean,
  sourceName: string,
  fxKind: ZeliosFx["kind"] = "damage",
  fromPos?: BoardPos,
  element?: ZeliosElement
): number {
  if (!target.alive) return 0;
  let dmg = Math.max(1, Math.round(rawDamage));

  // Evasión parcial (50%)
  if (target.status.evasionTurns > 0 && detRoll(state.seq + state.turnNumber * 17) < 0.5) {
    target.status.evasionTurns = Math.max(0, target.status.evasionTurns - 1);
    target.status.freeStepReady = true;
    pushFx(state, "shield", target.pos, "ESQUIVA", "#38bdf8", fromPos, element);
    pushLog(state, `${target.name} esquiva el impacto y gana paso táctico.`, "shield", target.name);
    return 0;
  }

  let absorbed = 0;
  if (target.shield > 0) {
    absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed;
    dmg -= absorbed;
  }

  target.hp = Math.max(0, target.hp - dmg);
  state.seq += 1;
  target.lastHitSeq = state.seq;

  const label = isCrit ? `¡CRÍTICO! -${rawDamage}` : `-${rawDamage}`;
  pushFx(
    state,
    isCrit ? "crit" : fxKind,
    target.pos,
    label,
    isCrit ? "#facc15" : absorbed > 0 && dmg === 0 ? "#38bdf8" : "#fb7185",
    fromPos,
    element
  );

  if (target.hp <= 0) {
    target.alive = false;
    pushFx(state, "ko", target.pos, "DERROTADO", "#f43f5e");
    pushLog(state, `${sourceName} derrota a ${target.name}.`, "ko", sourceName);
    checkOutcome(state);
    return rawDamage;
  }

  // Reacciones elementales (si se golpea con un elemento distinto al último registrado)
  if (element && fxKind !== "dot" && fxKind !== "push" && fxKind !== "reaction") {
    const reaction = resolveElementalReaction(target.lastElementHit, element);
    if (reaction) {
      target.lastElementHit = undefined;
      const rxDmg = Math.min(reaction.bonusDamage, Math.max(0, target.hp));
      target.hp = Math.max(0, target.hp - rxDmg);
      pushFx(state, "reaction", target.pos, `${reaction.name.toUpperCase()} -${reaction.bonusDamage}`, reaction.color, fromPos, element);
      pushLog(state, `¡Reacción ${reaction.summary} sobre ${target.name}!`, "astral", sourceName);

      if (reaction.statusApplied) {
        if (reaction.statusApplied.kind === "burn" || reaction.statusApplied.kind === "poison") {
          target.status.dotTurns = reaction.statusApplied.turns;
          target.status.dotDamage = reaction.statusApplied.dot;
          target.status.dotKind = reaction.statusApplied.kind;
        } else if (reaction.statusApplied.kind === "slow") {
          target.status.slowTurns = reaction.statusApplied.turns;
        } else if (reaction.statusApplied.kind === "def_break") {
          target.status.defBreakTurns = reaction.statusApplied.turns;
        } else if (reaction.statusApplied.kind === "overload") {
          target.status.overloadTurns = reaction.statusApplied.turns;
        }
      }

      if (target.hp <= 0) {
        target.alive = false;
        pushFx(state, "ko", target.pos, "DERROTADO", "#f43f5e");
        pushLog(state, `${reaction.name} derrota a ${target.name}.`, "ko", sourceName);
        checkOutcome(state);
      }
      return rawDamage + reaction.bonusDamage;
    } else {
      target.lastElementHit = element;
    }
  }
  return rawDamage;
}

function applyHealToUnit(state: ZeliosMatchState, target: ZeliosUnit, amount: number): number {
  if (!target.alive) return 0;
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + Math.round(amount));
  const gained = target.hp - before;
  state.seq += 1;
  target.lastHealSeq = state.seq;
  pushFx(state, "heal", target.pos, `+${Math.max(gained, 0)}`, "#34d399");
  return gained;
}

function applyShieldToUnit(state: ZeliosMatchState, target: ZeliosUnit, amount: number): number {
  if (!target.alive) return 0;
  const before = target.shield;
  target.shield = Math.min(target.maxShield, target.shield + Math.round(amount));
  const gained = target.shield - before;
  pushFx(state, "shield", target.pos, `+${Math.round(amount)} ESC`, "#38bdf8");
  return gained;
}

function applyPush(
  state: ZeliosMatchState,
  attacker: ZeliosUnit,
  target: ZeliosUnit
): void {
  if (!target.alive || target.isPillar) return;
  const dir = getDirectionVector(attacker.pos, target.pos);
  if (dir.dx === 0 && dir.dy === 0) return;
  const dest: BoardPos = { x: target.pos.x + dir.dx, y: target.pos.y + dir.dy };

  if (!inBounds(dest, state.boardSize) || isCoverAt(state, dest) || getUnitAt(state, dest)) {
    const wallDmg = 6;
    applyDamageToUnit(state, target, wallDmg, false, "Colisión", "push");
    pushLog(state, `${target.name} choca al ser empujado (-${wallDmg} HP).`, "damage", attacker.name);
    return;
  }

  target.pos = dest;
  pushFx(state, "push", dest, "EMPUJE", "#38bdf8");
  const tile = getTileEffect(state, dest);
  if (tile?.kind === "zodia_corrupt" && target.team === "zelios") {
    applyDamageToUnit(state, target, 5, false, "Corrupción", "dot");
  }
}

export function previewZeliosAction(
  state: ZeliosMatchState,
  mode: "move" | "attack" | "skill-0" | "skill-1" | "skill-2" | "skill-3" | "pet",
  unit: ZeliosUnit,
  target: BoardPos
): ZeliosPreview | null {
  if (!unit.alive) return null;

  if (mode === "move") {
    const valid = getAvailableMoves(state, unit).some((p) => samePos(p, target));
    if (!valid) return null;
    return {
      valid: true,
      pulsoCost: 0,
      affectedTiles: [target],
    };
  }

  if (mode === "attack") {
    const targetUnit = getUnitAt(state, target);
    if (!targetUnit || targetUnit.team === unit.team) return null;
    const valid = getBasicAttackTargets(state, unit).some((p) => samePos(p, target));
    if (!valid) return null;
    const inertiaBonus = unit.inertiaSteps >= 2 ? 2 : 0;
    const est = estimateRawDamage(
      state,
      unit,
      targetUnit,
      unit.basicAttackType,
      1.0,
      inertiaBonus
    );
    return {
      valid: true,
      pulsoCost: 0,
      affectedTiles: [target],
      estimatedDamage: est.dmg,
      resonanceBonus: est.resonance,
      elementalAdvantage: est.advantage,
    };
  }

  if (mode.startsWith("skill-")) {
    const idx = Number(mode.replace("skill-", "")) || 0;
    const skill: ZeliosSkill | undefined = unit.skills[idx];
    if (!skill) return null;
    const valid = getSkillTargets(state, unit, idx).some((p) => samePos(p, target));
    if (!valid) return null;
    const affected =
      skill.aoeShape === "cross" ? getCrossTiles(target, state.boardSize) : [target];
    const targetUnit = getUnitAt(state, target);
    if (skill.targetKind === "ally" && targetUnit) {
      return {
        valid: true,
        pulsoCost: skill.pulsoCost,
        affectedTiles: affected,
        estimatedHeal: skill.effect?.heal || 0,
        estimatedShield: skill.effect?.shield || 0,
      };
    }
    if (targetUnit && targetUnit.team !== unit.team) {
      const hits = skill.hits || 1;
      const est = estimateRawDamage(state, unit, targetUnit, skill.damageType, skill.multiplier);
      return {
        valid: true,
        pulsoCost: skill.pulsoCost,
        affectedTiles: affected,
        estimatedDamage: est.dmg * hits,
        resonanceBonus: est.resonance,
        elementalAdvantage: est.advantage,
      };
    }
    return {
      valid: true,
      pulsoCost: skill.pulsoCost,
      affectedTiles: affected,
    };
  }

  if (mode === "pet" && unit.petSkill) {
    const valid = getPetTargets(state, unit).some((p) => samePos(p, target));
    if (!valid) return null;
    const affected =
      unit.petSkill.aoeShape === "cross" ? getCrossTiles(target, state.boardSize) : [target];
    return {
      valid: true,
      pulsoCost: 0,
      affectedTiles: affected,
      estimatedDamage:
        unit.petSkill.targetKind === "enemy" ? unit.petSkill.power : undefined,
      estimatedHeal: unit.petSkill.healAmount || undefined,
      estimatedShield: unit.petSkill.shieldAmount || undefined,
    };
  }

  return null;
}

function advanceTurn(state: ZeliosMatchState): void {
  if (state.phase !== "active") return;
  const total = state.turnOrder.length;
  for (let i = 1; i <= total; i++) {
    const nextIdx = (state.activeUnitIndex + i) % total;
    if (nextIdx <= state.activeUnitIndex) {
      state.roundNumber += 1;
    }
    const nextId = state.turnOrder[nextIdx];
    const nextUnit = getUnitById(state, nextId);
    if (nextUnit && nextUnit.alive) {
      state.activeUnitIndex = nextIdx;
      state.activeUnitId = nextId;
      state.turnNumber += 1;
      nextUnit.deriva = nextUnit.maxDeriva - (nextUnit.status.slowTurns > 0 ? 1 : 0);
      nextUnit.deriva = Math.max(nextUnit.isPillar ? 0 : 1, nextUnit.deriva);
      nextUnit.basicAttackUsed = false;
      nextUnit.inertiaSteps = 0;
      nextUnit.inertiaDir = null;

      // Regenerar energía Zodia (escala según zodiaRegen + runas puras)
      const tile = getTileEffect(state, nextUnit.pos);
      let gain = Math.max(1, Number(nextUnit.zodiaRegen ?? 1));
      if (tile?.kind === "zodia_pure") gain += 1;
      if (nextUnit.status.stunned) {
        gain = 0;
        nextUnit.status.stunned = false;
        pushLog(state, `${nextUnit.name} sufre interferencia y no regenera Zodia.`, "astral", nextUnit.name);
      }
      nextUnit.pulso = clamp(nextUnit.pulso + gain, 0, nextUnit.maxPulso);
      return;
    }
  }
}

export function applyZeliosAction(
  prevState: ZeliosMatchState,
  action: ZeliosAction
): ZeliosMatchState {
  // Fase de Posicionamiento Inicial (antes del turno 1)
  if (prevState.phase === "setup") {
    if (action.type === "start_battle") {
      const state = cloneState(prevState);
      state.phase = "active";
      pushLog(state, "¡Combate iniciado! Ordenado por Velocidad (VEL).", "astral");
      return state;
    }
    if (action.type === "set_spawn") {
      const state = cloneState(prevState);
      const unit = getUnitById(state, action.unitId);
      if (!unit || unit.team !== "zelios") return prevState;
      const isAllowed = state.playerSpawnTiles.some((p) => samePos(p, action.to));
      if (!isAllowed) return prevState;
      const other = getUnitAt(state, action.to);
      if (other && other.team === "zelios" && other.id !== unit.id) {
        other.pos = { ...unit.pos };
      } else if (other && other.id !== unit.id) {
        return prevState;
      }
      unit.pos = { ...action.to };
      return state;
    }
    return prevState;
  }

  if (prevState.phase !== "active") return prevState;
  if (action.type === "set_spawn" || action.type === "start_battle") return prevState;
  const state = cloneState(prevState);
  const unit = getUnitById(state, action.unitId);
  if (!unit || !unit.alive || unit.id !== state.activeUnitId) return prevState;

  if (action.type === "move") {
    const reachable = getAvailableMoves(state, unit);
    if (!reachable.some((p) => samePos(p, action.to))) return prevState;

    const tacklePen = getMoveTacklePenalty(state, unit);
    const cost = getMoveCost(unit, action.to, state);
    const straight = isStraightLine(unit.pos, action.to);
    const dist = manhattan(unit.pos, action.to);
    const dir = stepToDirection(unit.pos, action.to);

    if (tacklePen > 0) {
      pushFx(state, "tackle", unit.pos, "¡PLACADO! -1 PM", "#f59e0b");
      pushLog(state, `${unit.name} huye del placaje (-1 PM extra).`, "neutral", unit.name);
    }

    if (straight && dist >= 2) {
      unit.inertiaDir = dir;
      unit.inertiaSteps = dist;
    } else {
      unit.inertiaDir = dir;
      unit.inertiaSteps = dist === 1 && unit.inertiaDir === dir ? unit.inertiaSteps + 1 : 1;
    }

    unit.pos = { ...action.to };
    unit.deriva = Math.max(0, unit.deriva - cost);
    if (unit.status.freeStepReady) unit.status.freeStepReady = false;

    const tile = getTileEffect(state, unit.pos);
    if (tile?.kind === "zodia_pure") {
      unit.tension = clamp(unit.tension + 1, 0, unit.maxTension);
      pushFx(state, "resonance", unit.pos, "+1 TENSIÓN", "#22d3ee");
      pushLog(state, `${unit.name} se sincroniza con un nodo de Zodia Puro.`, "astral", unit.name);
    } else if (tile?.kind === "zodia_corrupt" && unit.team === "zelios") {
      applyDamageToUnit(state, unit, 5, false, "Zodia Corrupto", "dot");
      pushLog(state, `${unit.name} pisa Zodia corrupto (-5 HP).`, "corrupt", unit.name);
    } else if (tile?.kind === "tide") {
      unit.pulso = clamp(unit.pulso + 1, 0, unit.maxPulso);
      pushLog(state, `${unit.name} absorbe una corriente (+1 pulso).`, "astral", unit.name);
    } else {
      pushLog(
        state,
        `${unit.name} avanza${straight && dist >= 2 ? " con Inercia" : ""}.`,
        "neutral",
        unit.name
      );
    }
    return state;
  }

  if (action.type === "attack") {
    const valid = getBasicAttackTargets(state, unit).some((p) => samePos(p, action.target));
    if (!valid) return prevState;
    const target = getUnitAt(state, action.target);
    if (!target || target.team === unit.team) return prevState;

    const inertiaBonus = unit.inertiaSteps >= 2 ? 2 : 0;
    const est = estimateRawDamage(
      state,
      unit,
      target,
      unit.basicAttackType,
      1.0,
      inertiaBonus
    );
    const isCrit = detRoll(state.seq + unit.spd + state.turnNumber * 13) < unit.critRate;
    const finalDmg = Math.round(est.dmg * (isCrit ? 1.45 : 1.0));

    unit.basicAttackUsed = true;
    unit.tension = clamp(unit.tension + 1, 0, unit.maxTension);

    applyDamageToUnit(state, target, finalDmg, isCrit, unit.name, "damage", unit.pos, unit.element);
    pushLog(
      state,
      `${unit.name} usa ${unit.basicAttackName} contra ${target.name} (-${finalDmg} HP${
        isCrit ? " ¡Crítico!" : ""
      }${est.resonance ? " · Resonancia" : ""}).`,
      "damage",
      unit.name
    );
    return state;
  }

  if (action.type === "skill") {
    const check = canUseSkill(unit, action.skillIndex);
    if (!check.ok) return prevState;
    const skill = unit.skills[action.skillIndex];
    const valid = getSkillTargets(state, unit, action.skillIndex).some((p) =>
      samePos(p, action.target)
    );
    if (!valid) return prevState;

    unit.pulso = Math.max(0, unit.pulso - skill.pulsoCost);
    unit.cooldowns[skill.id] = skill.cooldown;
    unit.tension = clamp(unit.tension + 1, 0, unit.maxTension);

    const affected =
      skill.aoeShape === "cross" ? getCrossTiles(action.target, state.boardSize) : [action.target];

    if (skill.targetKind === "ally") {
      const target = getUnitAt(state, action.target);
      if (target && target.team === unit.team) {
        if (skill.effect?.heal) applyHealToUnit(state, target, skill.effect.heal);
        if (skill.effect?.shield) applyShieldToUnit(state, target, skill.effect.shield);
        if (skill.effect?.type === "evasion") target.status.evasionTurns = skill.effect.turns || 2;
        if (skill.effect?.type === "buff_atk") target.status.atkBuffTurns = skill.effect.turns || 2;
        pushLog(
          state,
          `${unit.name} canaliza ${skill.name} sobre ${target.name}.`,
          "shield",
          unit.name
        );
      }
      return state;
    }

    let hitAny = false;
    for (const tilePos of affected) {
      const target = getUnitAt(state, tilePos);
      if (!target || target.team === unit.team) continue;
      hitAny = true;

      const hits = skill.hits || 1;
      let totalDealt = 0;
      let anyCrit = false;

      for (let h = 0; h < hits; h++) {
        if (!target.alive) break;
        const est = estimateRawDamage(state, unit, target, skill.damageType, skill.multiplier);
        const critChance = unit.critRate + (skill.critBonus || 0);
        const isCrit = detRoll(state.seq + h * 7 + state.turnNumber * 19) < critChance;
        if (isCrit) anyCrit = true;
        const dmg = Math.round(est.dmg * (isCrit ? 1.45 : 1.0));
        totalDealt += applyDamageToUnit(state, target, dmg, isCrit, unit.name, "damage", unit.pos, unit.element);
      }

      if (skill.effect) {
        switch (skill.effect.type) {
          case "burn":
            target.status.dotTurns = skill.effect.turns || 2;
            target.status.dotDamage = skill.effect.dot || 5;
            target.status.dotKind = "burn";
            break;
          case "poison":
            target.status.dotTurns = skill.effect.turns || 2;
            target.status.dotDamage = skill.effect.dot || 5;
            target.status.dotKind = "poison";
            break;
          case "debuff_def":
            target.status.defBreakTurns = skill.effect.turns || 2;
            break;
          case "slow_atk":
            target.status.slowTurns = skill.effect.turns || 2;
            target.status.overloadTurns = skill.effect.turns || 2;
            break;
          case "overcharge":
            target.status.overloadTurns = skill.effect.turns || 2;
            break;
          case "stun":
            if (detRoll(state.seq + 31) < (skill.effect.chance || 0.45)) {
              target.status.stunned = true;
            }
            break;
          case "lifesteal":
            if (totalDealt > 0) {
              applyHealToUnit(state, unit, Math.round(totalDealt * (skill.effect.ratio || 0.4)));
            }
            break;
          case "push":
            applyPush(state, unit, target);
            break;
          case "shield":
            if (skill.effect.shield) applyShieldToUnit(state, unit, skill.effect.shield);
            break;
          case "buff_atk":
            unit.status.atkBuffTurns = skill.effect.turns || 2;
            break;
          case "evasion":
            unit.status.evasionTurns = skill.effect.turns || 2;
            break;
          default:
            break;
        }
      }

      pushLog(
        state,
        `${unit.name} ejecuta ${skill.name} sobre ${target.name} (-${totalDealt} HP${
          anyCrit ? " ¡Crítico!" : ""
        }).`,
        "damage",
        unit.name
      );
    }

    if (!hitAny) {
      pushLog(state, `${unit.name} lanza ${skill.name} sin alcanzar objetivos.`, "neutral", unit.name);
    }
    return state;
  }

  if (action.type === "pet") {
    const check = canUsePet(unit);
    if (!check.ok || !unit.petSkill) return prevState;
    const pet = unit.petSkill;
    const valid = getPetTargets(state, unit).some((p) => samePos(p, action.target));
    if (!valid) return prevState;

    unit.tension = Math.max(0, unit.tension - pet.tensionCost);
    unit.petUsedThisBattle = true;

    const affected =
      pet.aoeShape === "cross" ? getCrossTiles(action.target, state.boardSize) : [action.target];

    if (pet.targetKind === "ally" || pet.targetKind === "self") {
      const target = getUnitAt(state, action.target) || unit;
      if (pet.healAmount) applyHealToUnit(state, target, pet.healAmount);
      if (pet.shieldAmount) applyShieldToUnit(state, target, pet.shieldAmount);
      pushFx(state, "pet", target.pos, `${pet.emoji} ${pet.name}`, "#a78bfa");
      pushLog(state, `${pet.emoji} ${pet.name} asiste a ${target.name}.`, "heal", unit.name);
      return state;
    }

    for (const tilePos of affected) {
      const target = getUnitAt(state, tilePos);
      if (!target || target.team === unit.team) continue;
      const mult = getElementalMult(pet.element, target.element);
      const dmg = Math.round(pet.power * mult);
      applyDamageToUnit(state, target, dmg, false, pet.name, "pet", unit.pos, pet.element);
    }
    pushFx(state, "pet", action.target, `${pet.emoji} ¡ASISTENCIA!`, "#a78bfa");
    pushLog(state, `${unit.name} invoca ${pet.emoji} ${pet.name}!`, "astral", unit.name);
    return state;
  }

  if (action.type === "item") {
    if (state.itemsUsedCount >= state.maxItemsPerBattle) return prevState;
    const slot = state.consumables.find((c) => c.id === action.itemId);
    if (!slot || slot.qty <= 0) return prevState;

    slot.qty -= 1;
    state.itemsUsedCount += 1;

    if (slot.effect === "heal") {
      applyHealToUnit(state, unit, slot.value);
      unit.status.dotTurns = 0;
      pushLog(state, `${unit.name} usa ${slot.name} (+${slot.value} HP).`, "heal", unit.name);
    } else if (slot.effect === "pulso") {
      unit.pulso = clamp(unit.pulso + slot.value, 0, unit.maxPulso);
      pushFx(state, "item", unit.pos, `+${slot.value} PULSO`, "#22d3ee");
      pushLog(state, `${unit.name} usa ${slot.name} (+${slot.value} pulso).`, "astral", unit.name);
    } else if (slot.effect === "shield") {
      applyShieldToUnit(state, unit, slot.value);
      pushLog(state, `${unit.name} usa ${slot.name} (+${slot.value} escudo).`, "shield", unit.name);
    } else if (slot.effect === "purify") {
      unit.status.dotTurns = 0;
      unit.status.defBreakTurns = 0;
      unit.status.slowTurns = 0;
      unit.status.overloadTurns = 0;
      applyHealToUnit(state, unit, slot.value);
      pushLog(state, `${unit.name} purifica estados con ${slot.name}.`, "astral", unit.name);
    }
    return state;
  }

  if (action.type === "end_turn") {
    // Procesar DoT y corrupción al cierre del turno de la unidad
    if (unit.status.dotTurns > 0 && unit.alive) {
      const dot = unit.status.dotDamage || 5;
      applyDamageToUnit(
        state,
        unit,
        dot,
        false,
        unit.status.dotKind === "burn" ? "Quemadura" : "Veneno",
        "dot"
      );
      unit.status.dotTurns -= 1;
    }

    const tile = getTileEffect(state, unit.pos);
    if (tile?.kind === "zodia_corrupt" && unit.team === "zelios" && unit.alive) {
      applyDamageToUnit(state, unit, 5, false, "Zodia Corrupto", "dot");
    }

    // Decrementar cooldowns y estados
    for (const key of Object.keys(unit.cooldowns)) {
      if (unit.cooldowns[key] > 0) unit.cooldowns[key] -= 1;
    }
    if (unit.status.overloadTurns > 0) unit.status.overloadTurns -= 1;
    if (unit.status.defBreakTurns > 0) unit.status.defBreakTurns -= 1;
    if (unit.status.slowTurns > 0) unit.status.slowTurns -= 1;
    if (unit.status.atkBuffTurns > 0) unit.status.atkBuffTurns -= 1;
    if (unit.status.evasionTurns > 0) unit.status.evasionTurns -= 1;

    // Decrementar losetas temporales
    state.tiles = state.tiles
      .map((t) => (t.persistent ? t : { ...t, turnsLeft: t.turnsLeft - 1 }))
      .filter((t) => t.persistent || t.turnsLeft > 0);

    if (state.phase === "active") {
      advanceTurn(state);
    }
    return state;
  }

  return prevState;
}

export interface ChapterRewardResult {
  expGained: number;
  polvoGained: number;
  firstClearBonus: number;
  isFirstClear: boolean;
  oldLevel: number;
  oldExp: number;
  oldExpNext: number;
  leveledUp: boolean;
  newLevel: number;
  newExp: number;
  newExpNext: number;
  droppedItem: Record<string, unknown> | null;
  droppedItems: Array<Record<string, unknown>>;
}

function rollRarityForChapter(chapter: ZeliosChapter): "comun" | "raro" | "epico" | "legendario" {
  const r = Math.random();
  if (chapter.difficulty === "Élite") {
    if (r < 0.27) return "legendario";
    if (r < 0.75) return "epico";
    return "raro";
  }
  if (chapter.difficulty === "Jefe") {
    if (r < 0.18) return "legendario";
    if (r < 0.6) return "epico";
    return "raro";
  }
  if (chapter.difficulty === "Desafío") {
    if (r < 0.1) return "legendario";
    if (r < 0.4) return "epico";
    if (r < 0.85) return "raro";
    return "comun";
  }
  // Normal (Cap 1)
  if (r < 0.03) return "legendario";
  if (r < 0.18) return "epico";
  if (r < 0.6) return "raro";
  return "comun";
}

function pickLootItem(chapter: ZeliosChapter, idx: number): Record<string, unknown> | null {
  const combined = [
    ...ZELIOS_ARSENAL_CATALOG,
    ...(Array.isArray(EQUIPMENT_CATALOG) ? (EQUIPMENT_CATALOG as Array<Record<string, unknown>>) : []),
  ];
  if (combined.length === 0) return null;
  const rarity = rollRarityForChapter(chapter);
  let pool = combined.filter(
    (item) => String(item.rarity || "comun") === rarity
  );
  if (pool.length === 0) {
    pool = combined;
  }
  // Dar prioridad (65%) a piezas exclusivas del arsenal Zelios cuando existan en esa rareza
  const zeliosPool = pool.filter((item) => String(item.id || "").startsWith("zel_"));
  const chosenPool = zeliosPool.length > 0 && Math.random() < 0.65 ? zeliosPool : pool;
  const chosen = chosenPool[Math.floor(Math.random() * chosenPool.length)];
  const uniqueSuffix = `${Date.now().toString(36)}_${idx}_${Math.floor(Math.random() * 999)}`;
  return {
    ...chosen,
    id: `${String(chosen.id)}_${uniqueSuffix}`,
    baseId: String(chosen.id),
    upgradeLevel: 0,
    gems: [],
  };
}

export function calculateChapterRewards(
  chapter: ZeliosChapter,
  hero: Record<string, unknown>
): ChapterRewardResult {
  const clearedIds = Array.isArray(hero?.zeliosClearedChapters)
    ? (hero.zeliosClearedChapters as string[])
    : [];
  const isFirstClear = !clearedIds.includes(chapter.id);
  const firstClearBonus = isFirstClear ? Math.round(chapter.rewards.polvoEstelar * 0.25) : 0;

  const expGained = chapter.rewards.exp;
  const polvoGained = chapter.rewards.polvoEstelar + firstClearBonus;

  const oldLevel = Number(hero?.level || 1);
  const oldExp = Number(hero?.exp || 0);
  const oldExpNext = Number(hero?.expNext || 120);

  let newLevel = oldLevel;
  let newExp = oldExp + expGained;
  let newExpNext = oldExpNext;
  let leveledUp = false;

  while (newExp >= newExpNext) {
    newExp -= newExpNext;
    newLevel += 1;
    newExpNext = Math.round(newExpNext * 1.28);
    leveledUp = true;
  }

  // Botín mejorado: 1 pieza garantizada + probabilidad de 2da pieza en Jefes / Élite / Primera vez
  const droppedItems: Array<Record<string, unknown>> = [];
  const firstDrop = pickLootItem(chapter, 0);
  if (firstDrop) droppedItems.push(firstDrop);

  const bonusDropChance =
    chapter.difficulty === "Élite"
      ? 0.85
      : chapter.difficulty === "Jefe"
        ? 0.65
        : isFirstClear
          ? 0.55
          : 0.28;
  if (Math.random() < bonusDropChance) {
    const secondDrop = pickLootItem(chapter, 1);
    if (secondDrop) droppedItems.push(secondDrop);
  }

  // Ordenar para revelar el mejor objeto con más emoción al final
  const rarityRank: Record<string, number> = { comun: 1, raro: 2, epico: 3, legendario: 4 };
  droppedItems.sort(
    (a, b) => (rarityRank[String(a.rarity)] || 1) - (rarityRank[String(b.rarity)] || 1)
  );

  return {
    expGained,
    polvoGained,
    firstClearBonus,
    isFirstClear,
    oldLevel,
    oldExp,
    oldExpNext,
    leveledUp,
    newLevel,
    newExp,
    newExpNext,
    droppedItem: droppedItems[droppedItems.length - 1] || null,
    droppedItems,
  };
}
